import { useEffect, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Inbox, Search, Trash2 } from 'lucide-react';
import { CopyButton, EmptyState, ErrorNotice, Loading } from '../components/Feedback';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { api, type Distribution, type SchemaField, type Stats, type Submission } from '../lib/api';

const LIMIT = 20;
const EXPORT_LIMIT = 100;
const DATE_RANGES = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
];
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function timestampFor(range: string) {
  if (range === 'all') return null;
  const now = Math.floor(Date.now() / 1000);
  return range === 'today' ? now - now % 86400 : now - Number(range) * 86400;
}

function displayDate(timestamp: number) {
  return dateTime.format(timestamp * 1000);
}

function parseDevice(ua = '') {
  if (!ua) return '';
  const browser = [
    [/Edg\/(\d+)/, 'Edge'], [/Chrome\/(\d+)/, 'Chrome'], [/Firefox\/(\d+)/, 'Firefox'], [/Version\/(\d+).*Safari/, 'Safari'],
  ] as const;
  const match = browser.map(([regex, name]) => ({ name, version: ua.match(regex)?.[1] })).find(({ version }) => version);
  const platform = [
    [/iPhone/, 'iOS'], [/iPad/, 'iPadOS'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X/, 'macOS'], [/Linux/, 'Linux'],
  ] as const;
  return [match && `${match.name} ${match.version}`, platform.find(([regex]) => regex.test(ua))?.[1]].filter(Boolean).join(' · ');
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function csvCell(value: unknown) {
  if (value === null || value === undefined) return '';
  let text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (typeof value === 'string' && (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text))) text = "'" + text;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function ActivityChart({ daily }: { daily: Stats['daily'] }) {
  const counts = new Map(daily.map(({ date, count }) => [date, count]));
  const now = Date.now();
  const days = Array.from({ length: 30 }, (_, index) => {
    const day = new Date(now - (29 - index) * 86400000);
    const date = day.toISOString().slice(0, 10);
    return { date, label: shortDate.format(day), count: counts.get(date) ?? 0 };
  });
  const max = Math.max(1, ...days.map(({ count }) => count));

  return (
    <div role="img" aria-label={`Daily submissions over the last 30 days. ${days.reduce((sum, day) => sum + day.count, 0)} submissions.`} className="min-w-0">
      <div className="relative grid h-28 grid-cols-[repeat(30,minmax(0,1fr))] items-end gap-[3px] border-b sm:gap-[5px]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-rows-4 [&>span]:border-t [&>span]:border-dashed [&>span]:border-border"><span /><span /><span /><span /></div>
        {days.map(({ date, label, count }) => (
          <div key={date} title={`${label}: ${count} submissions`} aria-label={`${label}: ${count} submissions`}
            className={`relative rounded-t-sm transition-colors ${count ? 'bg-primary/75 hover:bg-primary' : 'bg-primary/15'}`}
            style={{ height: count ? `${Math.max(8, count / max * 100)}%` : '3px' }} />
        ))}
      </div>
      <div aria-hidden="true" className="mt-2 flex justify-between font-mono text-[10px] text-muted-foreground"><span>{days[0].label}</span><span>{days[14].label}</span><span>{days[29].label}</span></div>
    </div>
  );
}

function DistributionCard({ distribution }: { distribution: Distribution }) {
  if (distribution.data.length === 0) return null;
  const max = Math.max(1, distribution.data[0].count);
  return (
    <Card className="min-w-0">
      <CardHeader className="pb-4"><CardTitle className="text-base">Top values</CardTitle><CardDescription><code className="font-mono text-xs">{distribution.field}</code></CardDescription></CardHeader>
      <CardContent className="space-y-3">
        {distribution.data.slice(0, 6).map(({ value, count }) => (
          <div key={value}>
            <div className="mb-1.5 flex justify-between gap-3 text-xs">
              <span className="min-w-0 truncate" title={value}>{value || '(empty)'}</span>
              <span className="shrink-0 font-mono text-muted-foreground tabular-nums">{count.toLocaleString()}</span>
            </div>
            <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary/75" style={{ width: `${count / max * 100}%` }} /></div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function DetailField({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid gap-1 border-b py-3 last:border-0 sm:grid-cols-[115px_minmax(0,1fr)] sm:gap-3">
    <dt className="break-words text-xs font-medium text-muted-foreground">{label}</dt>
    <dd className="min-w-0 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{children}</dd>
  </div>;
}

function SubmissionDetail({ row, schema, onDelete }: { row: Submission; schema: SchemaField[]; onDelete: () => void }) {
  const device = parseDevice(row.meta?.ua);
  const location = [row.meta?.geo?.city, row.meta?.geo?.region, row.meta?.geo?.country].filter(Boolean).join(', ');
  const fieldNames = [...new Set([...schema.map(({ name }) => name), ...Object.keys(row.data)])];
  return (
    <>
      <div className="border-b px-5 pb-4 pt-6 pr-14 sm:px-6 sm:pr-14">
        <DialogTitle className="section-title">Submission details</DialogTitle>
        <DialogDescription className="mt-1 text-sm text-muted-foreground">{displayDate(row.created_at)}</DialogDescription>
      </div>
      <div className="space-y-6 p-5 sm:p-6">
        <section>
          <h2 className="font-display text-base font-semibold">Form fields</h2>
          {fieldNames.length > 0 ? <dl>{fieldNames.map((name) => <DetailField key={name} label={name}>{displayValue(row.data[name])}</DetailField>)}</dl> : <p className="mt-2 text-sm text-muted-foreground">This submission has no field values.</p>}
        </section>
        <section>
          <h2 className="font-display text-base font-semibold">Source</h2>
          <dl>
            <DetailField label="Submission ID"><span className="block font-mono text-xs">{row.id}</span><CopyButton value={row.id} label="Copy ID" className="mt-2" /></DetailField>
            {row.ip && <DetailField label="IP address">{row.ip}</DetailField>}
            {device && <DetailField label="Device">{device}</DetailField>}
            {row.meta?.referrer && <DetailField label="Referrer">{row.meta.referrer}</DetailField>}
            {location && <DetailField label="Location">{location}</DetailField>}
            {row.meta?.geo?.isp && <DetailField label="Network">{row.meta.geo.isp}</DetailField>}
            {!!row.dup_count && <DetailField label="Duplicates">{row.dup_count}{row.last_seen_at && ` · Last seen ${displayDate(row.last_seen_at)}`}</DetailField>}
          </dl>
        </section>
        <Button type="button" variant="outline" className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={onDelete}><Trash2 /> Delete submission</Button>
      </div>
    </>
  );
}

interface SubmissionsProps {
  appId: string;
  schema: SchemaField[];
  onConfigure: () => void;
}

export default function Submissions({ appId, schema, onConfigure }: SubmissionsProps) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [distributions, setDistributions] = useState<Distribution[]>([]);
  const [rows, setRows] = useState<Submission[]>([]);
  const [selected, setSelected] = useState<Submission | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [order, setOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [range, setRange] = useState('all');
  const [filterField, setFilterField] = useState('none');
  const [filterText, setFilterText] = useState('');
  const [filterValue, setFilterValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [revision, setRevision] = useState(0);
  const [confirm, setConfirm] = useState<'one' | 'all' | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const after = timestampFor(range);
  const isFiltered = range !== 'all' || (filterField !== 'none' && filterValue !== '');

  useEffect(() => {
    const timeout = window.setTimeout(() => { setFilterValue(filterText.trim()); setPage(1); }, 250);
    return () => window.clearTimeout(timeout);
  }, [filterText]);

  useEffect(() => {
    let current = true;
    const rangeStart = timestampFor(range);
    const candidates = schema.filter(({ type }) => ['string', 'email', 'url'].includes(type)).slice(0, 2);
    api.getStats(appId).then((result) => { if (current) setStats(result); }).catch(() => { if (current) setStats(null); });
    Promise.all(candidates.map(({ name }) => api.getFieldDistribution(appId, name, rangeStart ?? undefined).catch(() => null)))
      .then((results) => { if (current) setDistributions(results.filter((item): item is Distribution => item !== null && item.data.length > 0)); });
    return () => { current = false; };
  }, [appId, schema, range, revision]);

  useEffect(() => {
    let current = true;
    const rangeStart = timestampFor(range);
    setLoading(true);
    setError('');
    api.getSubmissions(appId, {
      page, limit: LIMIT, order,
      ...(rangeStart ? { after: rangeStart } : {}),
      ...(filterField !== 'none' && filterValue ? { filter_field: filterField.slice(6), filter_value: filterValue } : {}),
    }).then((result) => {
      if (!current) return;
      setRows(result.data);
      setTotal(result.total);
    }).catch((error) => {
      if (current) { setError(error instanceof Error ? error.message : 'Could not load submissions.'); setRows([]); }
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [appId, range, page, order, filterField, filterValue, revision]);

  function clearFilters() {
    setRange('all');
    setFilterField('none');
    setFilterText('');
    setFilterValue('');
    setPage(1);
  }

  async function deleteSubmissions() {
    if (busy || !confirm) return;
    setBusy(true);
    setActionError('');
    try {
      if (confirm === 'all') await api.clearSubmissions(appId);
      else if (selected) await api.deleteSubmission(appId, selected.id);
      setSelected(null);
      setPage(1);
      setRevision((value) => value + 1);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not delete submissions.');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  async function exportCsv() {
    if (exporting) return;
    setExporting(true);
    setActionError('');
    try {
      const filters = {
        limit: EXPORT_LIMIT, order,
        ...(after ? { after } : {}),
        ...(filterField !== 'none' && filterValue ? { filter_field: filterField.slice(6), filter_value: filterValue } : {}),
      };
      const first = await api.getSubmissions(appId, { ...filters, page: 1 });
      const all = [...first.data];
      const pages = Math.ceil(first.total / Math.max(first.limit, 1));
      for (let next = 2; next <= pages; next += 1) {
        const result = await api.getSubmissions(appId, { ...filters, page: next });
        all.push(...result.data);
      }
      const fieldNames = [...new Set([...schema.map(({ name }) => name), ...all.flatMap((row) => Object.keys(row.data))])];
      const lines = [
        [...fieldNames, 'submitted_at', 'ip', 'country'].map(csvCell).join(','),
        ...all.map((row) => [
          ...fieldNames.map((name) => row.data[name]),
          new Date(row.created_at * 1000).toISOString(), row.ip, row.meta?.geo?.country,
        ].map(csvCell).join(',')),
      ];
      const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `submissions-${appId}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not export submissions.');
    } finally {
      setExporting(false);
    }
  }

  const visibleFields = [...new Set([...schema.map(({ name }) => name), ...rows.flatMap((row) => Object.keys(row.data))])].slice(0, 4);
  const totalPages = Math.max(1, Math.ceil(total / LIMIT));
  const summary = [
    { label: 'Total', value: stats?.total ?? (isFiltered ? undefined : total) },
    { label: 'Today', value: stats?.today },
    { label: 'Last 7 days', value: stats?.week },
    { label: 'Last 30 days', value: stats?.month },
  ];

  return (
    <div className="min-w-0 space-y-5">
      <ErrorNotice message={actionError} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.map(({ label, value }, index) => (
          <Card key={label} className={`p-4 sm:p-5 ${index === 0 ? 'border-primary/15 bg-accent' : ''}`}>
            <p className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</p>
            <p className="mt-2 font-display text-[1.85rem] font-semibold leading-none tracking-tight tabular-nums sm:text-4xl">{value?.toLocaleString() ?? '—'}</p>
          </Card>
        ))}
      </div>

      <div className={`grid min-w-0 gap-4 ${distributions.length > 0 ? 'xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]' : ''}`}>
        <Card className="min-w-0">
          <CardHeader className="pb-4"><CardTitle>Submission activity</CardTitle><CardDescription>Daily submissions over the last 30 days</CardDescription></CardHeader>
          <CardContent><ActivityChart daily={stats?.daily ?? []} /></CardContent>
        </Card>
        {distributions.length > 0 && <div className={`grid min-w-0 gap-4 ${distributions.length > 1 ? 'sm:grid-cols-2' : ''}`}>{distributions.map((distribution) => <DistributionCard key={distribution.field} distribution={distribution} />)}</div>}
      </div>

      <Card className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
          <h2 className="section-title">Submission inbox</h2>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void exportCsv()} disabled={!total || exporting}><Download /> {exporting ? 'Exporting…' : 'Export CSV'}</Button>
            {(stats?.total ?? (isFiltered ? 0 : total)) > 0 && <Button type="button" variant="ghost" size="sm" className="hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirm('all')}><Trash2 /> Clear all</Button>}
          </div>
        </div>
        <div className="grid gap-2 border-t px-4 py-3 sm:flex sm:flex-wrap sm:items-center sm:px-5">
          <Select value={range} onValueChange={(value) => { setRange(value); setPage(1); }}>
            <SelectTrigger aria-label="Date range" className="sm:w-[136px]"><SelectValue /></SelectTrigger>
            <SelectContent>{DATE_RANGES.map(({ label, value }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
          </Select>
          {schema.length > 0 && <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-2 sm:flex">
            <Select value={filterField} onValueChange={(value) => { setFilterField(value); setPage(1); }}>
              <SelectTrigger aria-label="Filter field" className="truncate sm:w-[145px]"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="none">Filter by field</SelectItem>{schema.map(({ name }) => <SelectItem key={name} value={`field:${name}`}>{name}</SelectItem>)}</SelectContent>
            </Select>
            <div className="relative sm:w-48">
              <Search aria-hidden="true" className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input type="search" aria-label="Filter value" placeholder="Search values…" className="pl-9" value={filterText} onChange={(event) => setFilterText(event.target.value)} disabled={filterField === 'none'} />
            </div>
          </div>}
          {isFiltered && <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={clearFilters}>Reset filters</Button>}
        </div>
        {error ? (
          <div className="space-y-3 border-t p-4"><ErrorNotice message={error} /><Button variant="outline" onClick={() => setRevision((value) => value + 1)}>Try again</Button></div>
        ) : loading ? (
          <div className="border-t"><Loading label="Loading submissions…" /></div>
        ) : rows.length === 0 ? (
          <div className="border-t"><EmptyState icon={isFiltered ? Search : Inbox} title={isFiltered ? 'No matching submissions' : 'No submissions yet'}
            description={isFiltered ? 'Try a different search or choose a wider date range.' : schema.length > 0 ? 'New submissions will appear here when your form sends a request.' : 'Add form fields in Schema to start collecting submissions.'}
            action={isFiltered ? <Button variant="outline" size="sm" onClick={clearFilters}>Reset filters</Button> : !schema.length ? <Button variant="outline" size="sm" onClick={onConfigure}>Set up schema</Button> : undefined} /></div>
        ) : (
          <>
            <Table>
              <TableHeader><TableRow>
                <TableHead aria-sort={order === 'DESC' ? 'descending' : 'ascending'}>
                  <button type="button" className="flex items-center gap-1.5 rounded-sm" onClick={() => { setOrder(order === 'DESC' ? 'ASC' : 'DESC'); setPage(1); }}>
                    Received {order === 'DESC' ? <ArrowDown className="size-3.5" /> : <ArrowUp className="size-3.5" />}
                  </button>
                </TableHead>
                {visibleFields.map((name) => <TableHead key={name} className="max-w-[220px] truncate font-mono" title={name}>{name}</TableHead>)}
                <TableHead><span className="sr-only">Details</span></TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap text-xs font-medium">{displayDate(row.created_at)}{!!row.dup_count && <Badge className="ml-1.5 px-1.5 text-[10px]" title={`${row.dup_count} duplicates`}>×{row.dup_count}</Badge>}</TableCell>
                    {visibleFields.map((name) => <TableCell key={name} className="max-w-[220px] truncate" title={displayValue(row.data[name])}>{displayValue(row.data[name])}</TableCell>)}
                    <TableCell className="text-right"><Button type="button" variant="ghost" size="sm" onClick={() => setSelected(row)} aria-label={`View submission received ${displayDate(row.created_at)}`}>Details <ChevronRight /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">
              <p>{((page - 1) * LIMIT + 1).toLocaleString()}–{Math.min(page * LIMIT, total).toLocaleString()} of {total.toLocaleString()}</p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
                <span>Page {page} of {totalPages}</span>
                <Button variant="outline" size="icon" aria-label="Next page" disabled={page >= totalPages} onClick={() => setPage(page + 1)}><ChevronRight /></Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Dialog open={selected !== null} onOpenChange={(open) => { if (!open && !confirm) setSelected(null); }}>
        <DialogContent side>{selected && <SubmissionDetail row={selected} schema={schema} onDelete={() => setConfirm('one')} />}</DialogContent>
      </Dialog>
      <ConfirmDialog open={confirm !== null} onOpenChange={(open) => { if (!open && !busy) setConfirm(null); }} pending={busy} onConfirm={() => void deleteSubmissions()}
        title={confirm === 'all' ? 'Delete all submissions?' : 'Delete this submission?'}
        description={confirm === 'all' ? 'This permanently deletes every submission for this form, including those outside the current filters.' : 'This submission will be permanently removed from the inbox.'}
        action={confirm === 'all' ? 'Delete all submissions' : 'Delete submission'} />
    </div>
  );
}

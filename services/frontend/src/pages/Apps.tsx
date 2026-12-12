import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ClipboardList, Inbox, Plus, Search } from 'lucide-react';
import { EmptyState, ErrorNotice, FormIcon, Loading } from '../components/Feedback';
import Layout from '../components/Layout';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Input, Label, Textarea } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { api, type FormApp } from '../lib/api';
import { parseOrigins } from '../lib/utils';

function CreateFormDialog({ onCreate, className }: { onCreate: (form: FormApp) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get('name')).trim();
    if (!name) { setError('Enter a form name.'); return; }
    setPending(true);
    setError('');
    try {
      const form = await api.createApp({
        name,
        description: String(fields.get('description')).trim(),
        allowed_origins: parseOrigins(String(fields.get('origins'))),
      });
      setOpen(false);
      onCreate(form);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not create the form. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!pending) { setOpen(next); setError(''); } }}>
      <DialogTrigger asChild><Button className={className}><Plus /> New form</Button></DialogTrigger>
      <DialogContent>
        <FormIcon className="mb-4" />
        <DialogTitle className="section-title">Create a form</DialogTitle>
        <DialogDescription className="mb-6 mt-1 text-sm text-muted-foreground">Give the form a name, then define the fields it accepts.</DialogDescription>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="new-form-name">Name</Label>
            <Input id="new-form-name" name="name" placeholder="Product waitlist" maxLength={120} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-form-description">Description <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Textarea id="new-form-description" name="description" placeholder="What does this form collect?" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-form-origins">Allowed origins <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input id="new-form-origins" name="origins" placeholder="https://example.com" aria-describedby="new-form-origins-hint" />
            <p className="text-xs text-muted-foreground" id="new-form-origins-hint">Separate origins with commas. Leave blank to allow all origins.</p>
          </div>
          <ErrorNotice message={error} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? 'Creating…' : 'Create form'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const dateFormatter = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

export default function Apps() {
  const [forms, setForms] = useState<FormApp[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setForms(await api.getApps());
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load forms.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const q = query.trim().toLowerCase();
  const filtered = forms.filter((form) => `${form.name} ${form.slug} ${form.description || ''}`.toLowerCase().includes(q));
  const openCreated = (form: FormApp) => navigate(`/apps/${form.slug}?tab=schema`);
  const submissions = forms.reduce((sum, form) => sum + (form.submission_count ?? 0), 0);

  return (
    <Layout>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Forms</h1>
          <p className="page-description">Manage your forms, define what they accept, and review submissions.</p>
        </div>
        <CreateFormDialog onCreate={openCreated} />
      </div>

      <div className="mb-7 grid grid-cols-2 gap-3 sm:gap-4">
        {[
          { icon: ClipboardList, label: 'Forms', value: forms.length },
          { icon: Inbox, label: 'Submissions', value: submissions },
        ].map(({ icon, label, value }) => (
          <Card key={label} className="flex items-start gap-3 px-3.5 py-4 sm:gap-4 sm:px-5 sm:py-5">
            <FormIcon icon={icon} className="size-8 sm:size-10 [&_svg]:size-4 sm:[&_svg]:size-5" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</p>
              <p className="mt-1 font-display text-2xl font-semibold leading-none tracking-tight tabular-nums sm:text-[2rem]">{loading || error ? '—' : value.toLocaleString()}</p>
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5 sm:py-4">
          <h2 className="section-title">All forms</h2>
          <div className="relative w-full sm:w-[232px]">
            <Search aria-hidden="true" className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} type="search" aria-label="Search forms" placeholder="Search forms…" className="pl-9" />
          </div>
        </div>
        {loading ? <Loading label="Loading forms…" /> : error ? (
          <div className="space-y-3 p-5"><ErrorNotice message={error} /><Button variant="outline" onClick={() => void load()}>Try again</Button></div>
        ) : filtered.length === 0 ? (
          <EmptyState icon={q ? Search : undefined} title={q ? 'No matching forms' : 'Create your first form'} description={q ? 'Try a different name or clear the search.' : 'Define the fields your form accepts and get an endpoint for your site.'}
            action={q ? <Button variant="outline" size="sm" onClick={() => setQuery('')}>Clear search</Button> : <CreateFormDialog onCreate={openCreated} />} />
        ) : (
          <Table className="table-fixed">
            <TableHeader><TableRow><TableHead className="px-3.5 sm:px-5">Form</TableHead><TableHead className="w-[104px] px-2.5 text-right sm:w-36 sm:px-5">Submissions</TableHead><TableHead className="hidden w-36 sm:table-cell">Created</TableHead><TableHead className="w-11 px-0 sm:w-16"><span className="sr-only">Open</span></TableHead></TableRow></TableHeader>
            <TableBody>
              {filtered.map((form) => (
                <TableRow key={form.id}>
                  <TableCell className="min-w-0 px-3.5 sm:px-5">
                    <Link to={`/apps/${form.slug}`} className="flex min-w-0 items-center gap-3 rounded-sm">
                      <FormIcon className="hidden size-9 sm:grid" />
                      <div className="min-w-0">
                        <p className="max-w-[180px] truncate font-medium sm:max-w-[360px]" title={form.name}>{form.name}</p>
                        <p className="mt-0.5 max-w-[180px] truncate text-xs text-muted-foreground sm:max-w-[360px]" title={form.description || form.slug}>{form.description || form.slug}</p>
                      </div>
                    </Link>
                  </TableCell>
                  <TableCell className="px-2.5 text-right font-mono text-xs tabular-nums sm:px-5">{(form.submission_count ?? 0).toLocaleString()}</TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">{dateFormatter.format(form.created_at * 1000)}</TableCell>
                  <TableCell className="px-1 text-center sm:px-3">
                    <Button asChild variant="ghost" size="icon"><Link to={`/apps/${form.slug}`} aria-label={`Open ${form.name}`}><ArrowUpRight /></Link></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {!loading && !error && filtered.length > 0 && <p className="border-t px-5 py-3 text-xs text-muted-foreground">{filtered.length.toLocaleString()} {filtered.length === 1 ? 'form' : 'forms'}</p>}
      </Card>
    </Layout>
  );
}

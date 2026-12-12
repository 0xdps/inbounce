import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { CopyButton, ErrorNotice } from '../components/Feedback';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label, Textarea } from '../components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { api, type FormApp, type SchemaField } from '../lib/api';
import { parseOrigins } from '../lib/utils';

function endpoint(slug: string) {
  const { origin, hostname } = window.location;
  return hostname === 'manage.inbounce.app' || hostname === 'www.inbounce.app'
    ? `https://api.inbounce.app/submit/${slug}`
    : `${origin}/api/submit/${slug}`;
}

function createExamples(url: string, apiKey: string, fields: SchemaField[]) {
  const exampleValues = { string: 'Example text', email: 'reader@example.com', url: 'https://example.com', number: 42, boolean: true, date: '2026-01-15' };
  const payload = Object.fromEntries(fields.map(({ name, type }) => [name, exampleValues[type]]));
  const formattedPayload = JSON.stringify(payload, null, 2).replace(/\n/g, '\n  ');
  const inputTypes = { string: 'text', boolean: 'checkbox', number: 'number', date: 'date', email: 'email', url: 'url' };
  const inputs = fields.map(({ name, type, required }) => `  <label>
    ${name}
    <input name="${name}" type="${inputTypes[type]}"${required && type !== 'boolean' ? ' required' : ''}>
  </label>`).join('\n');
  const checkboxValues = fields
    .filter(({ type }) => type === 'boolean')
    .map(({ name }) => `    data.${name} = form.elements.namedItem('${name}').checked;\n`).join('');

  return {
    fetch: `const response = await fetch('${url}', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ${apiKey}',
  },
  body: JSON.stringify(${formattedPayload}),
});

if (!response.ok) throw new Error('Submission failed');`,
    curl: [
      `curl -X POST '${url}'`,
      "  -H 'Content-Type: application/json'",
      `  -H 'Authorization: Bearer ${apiKey}'`,
      `  -d '${JSON.stringify(payload)}'`,
    ].join(' \\' + '\n'),
    html: `<form id="inbounce-form">
${inputs}
  <button type="submit">Send</button>
  <output id="inbounce-status" aria-live="polite"></output>
</form>

<script type="module">
  const form = document.querySelector('#inbounce-form');
  const status = document.querySelector('#inbounce-status');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(
      [...new FormData(form)].filter(([, value]) => value !== '')
    );
${checkboxValues}    try {
      const response = await fetch('${url}', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ${apiKey}',
        },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error('Submission failed');
      status.textContent = 'Sent';
      form.reset();
    } catch {
      status.textContent = 'Unable to send. Try again.';
    }
  });
</script>`,
  };
}

const SNIPPET_TABS = [
  { id: 'fetch', label: 'JavaScript' },
  { id: 'curl', label: 'cURL' },
  { id: 'html', label: 'HTML' },
] as const;

export default function AppSettings({ app, schema, onChange }: { app: FormApp; schema: SchemaField[]; onChange: (app: FormApp) => void }) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<'rotate' | 'delete' | null>(null);
  const url = endpoint(app.slug);
  const examples = createExamples(url, showKey ? app.api_key : 'YOUR_FORM_API_KEY', schema);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const name = String(values.get('name')).trim();
    if (!name) { setError('Enter a form name.'); return; }
    setBusy(true);
    setError('');
    try {
      const updated = await api.updateApp(app.slug, { name, description: String(values.get('description')).trim(), allowed_origins: parseOrigins(String(values.get('origins'))) });
      onChange({ ...app, ...updated });
      setEditing(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save the form.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmChange() {
    if (busy || !confirmation) return;
    setBusy(true);
    setError('');
    try {
      if (confirmation === 'delete') {
        await api.deleteApp(app.slug);
        navigate('/apps', { replace: true });
      } else {
        const { api_key } = await api.rotateKey(app.slug);
        onChange({ ...app, api_key });
        setShowKey(false);
      }
      setConfirmation(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not complete the action.');
      setConfirmation(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <ErrorNotice message={error} />
      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <CardHeader><CardTitle>Connect your form</CardTitle><CardDescription>Send a JSON POST request to this endpoint using your form API key.</CardDescription></CardHeader>
          <CardContent className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted px-3 py-2">
              <div className="min-w-0 break-all font-mono text-xs"><span className="mr-2 font-semibold text-primary">POST</span>{url}</div>
              <CopyButton value={url} label="Copy URL" />
            </div>
            {!schema.length && <p className="text-sm text-muted-foreground">Add fields in Schema to include them in these examples.</p>}
            <Tabs defaultValue="fetch">
              <TabsList aria-label="Code example language">
                {SNIPPET_TABS.map(({ id, label }) => <TabsTrigger key={id} value={id} className="px-2.5 text-xs">{label}</TabsTrigger>)}
              </TabsList>
              {SNIPPET_TABS.map(({ id, label }) => (
                <TabsContent key={id} value={id} className="mt-2 overflow-hidden rounded-lg border bg-code text-white">
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2"><span className="text-xs text-white/70">{label} example</span><CopyButton value={examples[id]} label="Copy code" /></div>
                  <pre tabIndex={0} className="max-h-80 overflow-auto p-4 font-mono text-xs leading-6 text-indigo-100"><code>{examples[id]}</code></pre>
                </TabsContent>
              ))}
            </Tabs>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-start gap-3 space-y-0">
            <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent text-primary"><KeyRound className="size-4" /></span>
            <div><CardTitle>API key</CardTitle><CardDescription>Use this key to send submissions to this form.</CardDescription></div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-md border bg-muted p-3 font-mono text-xs [overflow-wrap:anywhere]" aria-label={showKey ? 'Form API key' : 'Form API key hidden'}>{showKey ? app.api_key : '•'.repeat(24)}</div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowKey(!showKey)} aria-pressed={showKey}>{showKey ? <EyeOff /> : <Eye />} {showKey ? 'Hide key' : 'Show key'}</Button>
              <CopyButton value={app.api_key} label="Copy key" />
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmation('rotate')}><RefreshCw /> Rotate key</Button>
            </div>
            <p className="text-xs text-muted-foreground">{showKey ? 'The examples now include your form key.' : 'Show the key to insert it into the examples.'}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div><CardTitle>Form settings</CardTitle><CardDescription>Update the form name, description, and allowed origins.</CardDescription></div>
          {!editing && <Button type="button" variant="outline" size="sm" onClick={() => { setError(''); setEditing(true); }}><Pencil /> Edit settings</Button>}
        </CardHeader>
        <CardContent>
          {editing ? (
            <form className="space-y-4" onSubmit={save}>
              <div className="space-y-2"><Label htmlFor="form-name">Name</Label><Input id="form-name" name="name" defaultValue={app.name} maxLength={120} required /></div>
              <div className="space-y-2"><Label htmlFor="form-description">Description</Label><Textarea id="form-description" name="description" defaultValue={app.description || ''} /></div>
              <div className="space-y-2">
                <Label htmlFor="form-origins">Allowed origins</Label><Textarea id="form-origins" name="origins" defaultValue={app.allowed_origins.join('\n')} placeholder="https://example.com" className="font-mono text-xs" aria-describedby="form-origins-hint" />
                <p id="form-origins-hint" className="text-xs text-muted-foreground">Use one origin per line or separate them with commas. Leave blank to allow all origins.</p>
              </div>
              <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setEditing(false)}>Cancel</Button><Button disabled={busy} type="submit">{busy ? 'Saving…' : 'Save changes'}</Button></div>
            </form>
          ) : (
            <dl className="grid gap-x-5 gap-y-4 border-t pt-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div><dt className="text-xs font-medium text-muted-foreground">Name</dt><dd className="mt-1 break-words">{app.name}</dd></div>
              <div><dt className="text-xs font-medium text-muted-foreground">Description</dt><dd className="mt-1 break-words">{app.description || '—'}</dd></div>
              <div><dt className="text-xs font-medium text-muted-foreground">Allowed origins</dt><dd className="mt-1 break-words font-mono text-xs">{app.allowed_origins.join(', ') || 'All origins'}</dd></div>
              <div><dt className="text-xs font-medium text-muted-foreground">Slug</dt><dd className="mt-1 flex flex-wrap items-center gap-2 break-all font-mono text-xs">{app.slug}<CopyButton value={app.slug} label="Copy slug" /></dd></div>
            </dl>
          )}
        </CardContent>
      </Card>

      <Card className="border-destructive/25">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div><CardTitle>Delete form</CardTitle><CardDescription>Permanently remove this form, its schema, and all submissions.</CardDescription></div>
          <Button type="button" variant="outline" className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirmation('delete')}><Trash2 /> Delete form</Button>
        </CardHeader>
      </Card>

      <ConfirmDialog open={confirmation !== null} onOpenChange={(open) => { if (!open && !busy) setConfirmation(null); }} pending={busy} onConfirm={() => void confirmChange()}
        title={confirmation === 'rotate' ? 'Rotate this API key?' : 'Delete this form?'}
        description={confirmation === 'rotate' ? 'The current key will stop working immediately. Update any site that sends submissions to this form.' : `“${app.name}” and all its submissions will be permanently deleted.`}
        action={confirmation === 'rotate' ? 'Rotate key' : 'Delete form'} />
    </div>
  );
}

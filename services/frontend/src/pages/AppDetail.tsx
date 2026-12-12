import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Braces, Cable, Inbox } from 'lucide-react';
import { EmptyState, FormIcon, Loading } from '../components/Feedback';
import Layout from '../components/Layout';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { api, type FormApp, type SchemaField } from '../lib/api';
import AppSettings from './AppSettings';
import SchemaBuilder from './SchemaBuilder';
import Submissions from './Submissions';

const TABS = [
  { label: 'Submissions', value: 'submissions', icon: Inbox },
  { label: 'Schema', value: 'schema', icon: Braces },
  { label: 'Setup', value: 'setup', icon: Cable },
];

function FormDetail({ slug }: { slug: string }) {
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<FormApp | null>(null);
  const [schema, setSchema] = useState<SchemaField[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const requestedTab = params.get('tab');
  const tab = TABS.find(({ value }) => value === requestedTab)?.value ?? 'submissions';

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    Promise.all([api.getApp(slug), api.getSchema(slug)])
      .then(([app, fields]) => {
        if (!current) return;
        setForm(app);
        setSchema(fields);
      })
      .catch((error) => {
        if (current) setError(error instanceof Error ? error.message : 'Could not load the form.');
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => { current = false; };
  }, [slug, attempt]);

  return (
    <Layout formName={form?.name}>
      {loading ? <Loading label="Loading form…" /> : !form || error ? (
        <Card>
          <EmptyState title="Could not open this form" description={error || 'The form is unavailable.'}
            action={<div className="flex flex-wrap items-center justify-center gap-2">
              <Button asChild variant="outline"><Link to="/apps"><ArrowLeft /> All forms</Link></Button>
              <Button onClick={() => setAttempt(attempt + 1)}>Try again</Button>
            </div>} />
        </Card>
      ) : (
        <>
          <div className="mb-6 flex min-w-0 items-start gap-4 sm:gap-5">
            <FormIcon className="mt-1 size-12 sm:size-[3.25rem] [&_svg]:size-6" />
            <div className="min-w-0">
              <h1 className="page-title break-words">{form.name}</h1>
              {form.description && <p className="page-description break-words">{form.description}</p>}
            </div>
          </div>
          <Tabs value={tab} onValueChange={(value) => setParams((current) => {
            const next = new URLSearchParams(current);
            if (value === 'submissions') next.delete('tab');
            else next.set('tab', value);
            return next;
          })}>
            <div className="mb-6 overflow-x-auto border-b">
              <TabsList aria-label="Form sections" className="h-auto rounded-none bg-transparent p-0">
                {TABS.map(({ label, value, icon: Icon }) => (
                  <TabsTrigger key={value} value={value} className="rounded-none border-b-2 border-transparent px-3 pb-3 pt-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none sm:px-4">
                    <Icon className="size-4" /> {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            <TabsContent value="submissions"><Submissions appId={slug} schema={schema} onConfigure={() => setParams({ tab: 'schema' })} /></TabsContent>
            <TabsContent value="schema" forceMount className="data-[state=inactive]:hidden"><SchemaBuilder appId={slug} schema={schema} hasSubmissions={!!form.submission_count} onSave={setSchema} /></TabsContent>
            <TabsContent value="setup"><AppSettings app={form} schema={schema} onChange={setForm} /></TabsContent>
          </Tabs>
        </>
      )}
    </Layout>
  );
}

export default function AppDetail() {
  const { slug } = useParams();
  return slug ? <FormDetail key={slug} slug={slug} /> : null;
}

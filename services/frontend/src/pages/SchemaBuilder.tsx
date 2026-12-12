import { useState, type FormEvent } from 'react';
import { AlertTriangle, Braces, Check, Plus, Save, Trash2 } from 'lucide-react';
import { EmptyState, ErrorNotice } from '../components/Feedback';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Checkbox } from '../components/ui/checkbox';
import { Input, Label } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { api, type FieldInput, type FieldType, type SchemaField } from '../lib/api';

const FIELD_TYPES: { value: FieldType; label: string }[] = [
  { value: 'string', label: 'Text' }, { value: 'email', label: 'Email' },
  { value: 'number', label: 'Number' }, { value: 'boolean', label: 'Boolean' },
  { value: 'url', label: 'URL' }, { value: 'date', label: 'Date' },
];
const FIELD_NAME_PATTERN = '[A-Za-z_][A-Za-z0-9_]*';

type DraftField = FieldInput & { key: string };

interface SchemaBuilderProps {
  appId: string;
  schema: SchemaField[];
  hasSubmissions: boolean;
  onSave: (fields: SchemaField[]) => void;
}

function toDraft(fields: SchemaField[]): DraftField[] {
  return fields.map((field) => ({ ...field, key: field.id }));
}

export default function SchemaBuilder({ appId, schema, hasSubmissions, onSave }: SchemaBuilderProps) {
  const [fields, setFields] = useState<DraftField[]>(() => toDraft(schema));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<'saved' | 'changed' | null>(null);

  function addField() {
    setFields((current) => [...current, { key: crypto.randomUUID(), name: '', type: 'string', required: false, unique: false, compound_key: null, position: current.length }]);
    setStatus('changed');
  }

  function update(key: string, next: Partial<FieldInput>) {
    setFields((current) => current.map((field) => field.key === key ? { ...field, ...next } : field));
    setStatus('changed');
  }

  function remove(key: string) {
    setFields((current) => current.filter((field) => field.key !== key));
    setStatus('changed');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || fields.length === 0) return;
    setSaving(true);
    setError('');
    try {
      const saved = await api.saveSchema(appId, fields.map((field, position) => ({
        name: field.name.trim(),
        type: field.type,
        required: field.required,
        unique: field.unique,
        compound_key: field.compound_key?.trim() || null,
        position,
      })));
      setFields(toDraft(saved));
      setStatus('saved');
      onSave(saved);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save the schema.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 border-b">
        <div><CardTitle>Form fields</CardTitle><CardDescription>Define the keys and types your endpoint accepts.</CardDescription></div>
        <Button type="button" variant="outline" onClick={addField} disabled={saving || fields.length >= 50}><Plus /> Add field</Button>
      </CardHeader>
      <form onSubmit={save}>
        {hasSubmissions && (
          <div className="mx-4 mt-4 flex items-start gap-2 rounded-md border bg-muted px-3.5 py-3 text-sm text-muted-foreground sm:mx-6">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>Schema changes apply to future submissions. Existing submission data is retained.</span>
          </div>
        )}
        {fields.length === 0 ? (
          <EmptyState icon={Braces} title="No fields yet" description="Add a field for each value you want to collect, such as an email address." action={<Button type="button" onClick={addField}><Plus /> Add first field</Button>} />
        ) : (
          <fieldset className="space-y-3 p-4 sm:p-6" disabled={saving}>
            <legend className="sr-only">Schema fields</legend>
            {fields.map((field, index) => {
              const id = `field-${field.key}`;
              return (
                <div key={field.key} className="rounded-lg border bg-card p-4">
                  <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_auto]">
                    <div className="space-y-2">
                      <Label htmlFor={`${id}-name`}>Field name</Label>
                      <Input id={`${id}-name`} value={field.name} onChange={(event) => update(field.key, { name: event.target.value })} placeholder="email" pattern={FIELD_NAME_PATTERN} spellCheck={false} className="font-mono text-xs" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`${id}-type`}>Type</Label>
                      <Select value={field.type} disabled={saving} onValueChange={(type: FieldType) => update(field.key, { type })}>
                        <SelectTrigger id={`${id}-type`}><SelectValue /></SelectTrigger>
                        <SelectContent>{FIELD_TYPES.map((type) => <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove field ${field.name || index + 1}`} className="hover:bg-destructive/10 hover:text-destructive" onClick={() => remove(field.key)}><Trash2 /></Button>
                  </div>
                  <div className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <div className="flex flex-wrap items-center gap-4">
                      <Label className="flex cursor-pointer items-center gap-2" htmlFor={`${id}-required`}>
                        <Checkbox id={`${id}-required`} checked={field.required} onCheckedChange={(value) => update(field.key, { required: value === true })} /> Required
                      </Label>
                      <Label className="flex cursor-pointer items-center gap-2" htmlFor={`${id}-unique`}>
                        <Checkbox id={`${id}-unique`} checked={field.unique} onCheckedChange={(value) => update(field.key, { unique: value === true })} /> Unique
                      </Label>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`${id}-group`} className="text-xs">Uniqueness group <span className="font-normal text-muted-foreground">(optional)</span></Label>
                      <Input id={`${id}-group`} className="h-8 font-mono text-xs" value={field.compound_key || ''} placeholder="group_name" pattern={FIELD_NAME_PATTERN} title="Fields in the same group must have a unique combination of values." onChange={(event) => update(field.key, { compound_key: event.target.value || null })} />
                    </div>
                  </div>
                </div>
              );
            })}
          </fieldset>
        )}
        {error && <ErrorNotice message={error} className="mx-4 mb-4 sm:mx-6" />}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-live="polite">
            <span>{fields.length} / 50 fields</span>
            {status === 'changed' && <Badge className="bg-muted text-muted-foreground">Unsaved changes</Badge>}
            {status === 'saved' && <span className="inline-flex items-center gap-1.5 text-signal"><Check className="size-4" /> Schema saved</span>}
          </div>
          <Button type="submit" disabled={saving || fields.length === 0 || status !== 'changed'}><Save /> {saving ? 'Saving…' : 'Save schema'}</Button>
        </div>
      </form>
    </Card>
  );
}

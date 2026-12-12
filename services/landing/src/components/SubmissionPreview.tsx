import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUpRight, Check, CornerDownRight, Inbox } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';

const EXAMPLES = [
  { email: 'maya@example.com', time: '10:42' },
  { email: 'jules@example.com', time: '10:39' },
];

export default function SubmissionPreview() {
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('alex@example.com');
  const [received, setReceived] = useState('');
  const [attempt, setAttempt] = useState(0);
  const rows = received ? [{ email: received, time: 'Just now' }, ...EXAMPLES.filter((row) => row.email !== received)] : EXAMPLES;
  useEffect(() => setReady(true), []);

  function sendSample(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim()) return;
    setReceived(email.trim());
    setAttempt((value) => value + 1);
  }

  return (
    <div className="preview-grid relative isolate rounded-[24px] border border-primary/10 p-4 sm:p-6 lg:p-7">
      <div className="mb-4 flex items-center justify-between gap-2 sm:mb-5">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-card px-2.5 py-1 font-mono text-[10px] font-medium text-accent-foreground">
          <span className="size-1.5 rounded-full bg-primary" /> Interactive preview
        </div>
        <span className="hidden font-mono text-[10px] font-medium text-accent-foreground sm:inline">FORM → INBOX</span>
      </div>
      <div className="rounded-lg border bg-card px-3.5 pb-3.5 pt-3 shadow-panel sm:px-4 sm:pb-4">
        <div className="mb-2.5 flex items-center gap-2 text-xs font-medium">
          <span className="grid size-6 place-items-center rounded bg-accent text-primary"><CornerDownRight className="size-3.5" /></span>
          Subscribe form
        </div>
        <form onSubmit={sendSample} className="flex flex-wrap items-end gap-2">
          <div className="min-w-[135px] flex-1">
            <label htmlFor="sample-email" className="mb-1 block text-[11px] font-medium text-muted-foreground">Email address</label>
            <Input id="sample-email" className="h-9 font-mono text-xs" type="email" name="email" value={email} required disabled={!ready} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <Button type="submit" size="sm" className="h-9" disabled={!ready}>Send sample <ArrowUpRight /></Button>
        </form>
      </div>

      <div className="relative flex h-12 items-center gap-2 pl-4 sm:pl-6">
        <span aria-hidden="true" className="flow-line absolute bottom-0 left-[25px] top-0 w-px sm:left-[35px]" />
        <span aria-hidden="true" className="relative z-10 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground sm:size-6"><ArrowDown className="size-3" /></span>
        <span className="relative rounded-full bg-card px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">POST /submit</span>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card shadow-panel">
        <div className="flex items-center justify-between gap-2 px-3.5 py-3 sm:px-4">
          <div className="flex items-center gap-2 font-medium"><Inbox className="size-4 text-primary" /> Submission inbox</div>
          <span className="inline-flex items-center gap-1 rounded-full bg-signal-surface px-2 py-0.5 font-mono text-[10px] font-medium text-signal"><Check className="size-3" /> {received ? 'Received' : 'Accepting data'}</span>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] border-y bg-muted px-3.5 py-1.5 font-mono text-[10px] text-muted-foreground sm:px-4"><span>Email</span><span>Received</span></div>
        <div aria-live="polite" className="divide-y">
          {rows.map((row, index) => (
            <div key={index === 0 && received ? attempt : row.email} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-3.5 py-2.5 sm:px-4 ${received && index === 0 ? 'preview-arrival bg-signal-surface/45' : ''}`}>
              <span className="truncate font-mono text-[11px]" title={row.email}>{row.email}</span>
              <span className="whitespace-nowrap text-[11px] text-muted-foreground">{row.time}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

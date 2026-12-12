import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, LoaderCircle, Mail } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';

export default function Waitlist({ endpoint }: { endpoint: string }) {
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'error' | 'joined'>('idle');
  useEffect(() => setReady(true), []);

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === 'sending' || !email.trim()) return;
    setStatus('sending');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!response.ok) throw new Error('Request failed');
      setStatus('joined');
    } catch {
      setStatus('error');
    }
  }

  return (
    <div className="w-full">
      {status === 'joined' ? (
        <div role="status" className="flex min-h-[3rem] w-full items-center gap-3 rounded-md bg-signal-surface px-4 py-3 font-medium text-signal"><Check className="size-5 shrink-0" /> You’re on the waitlist.</div>
      ) : (
        <form className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]" onSubmit={join}>
          <label htmlFor="waitlist-email" className="sr-only">Email address</label>
          <div className="relative min-w-0">
            <Mail aria-hidden="true" className="absolute left-3.5 top-4 size-4 text-muted-foreground" />
            <Input type="email" id="waitlist-email" placeholder="you@example.com" autoComplete="email" className="h-12 pl-10 text-foreground" value={email} onChange={(event) => setEmail(event.target.value)} required disabled={!ready || status === 'sending'} />
          </div>
          <Button type="submit" size="lg" className="justify-between sm:justify-center" disabled={!ready || status === 'sending'}>
            {status === 'sending' ? 'Joining…' : 'Join the waitlist'} {status === 'sending' ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}
          </Button>
        </form>
      )}
      {status === 'error' && <p role="alert" className="mt-2.5 text-sm text-red-200">Couldn’t join the waitlist. Try again.</p>}
    </div>
  );
}

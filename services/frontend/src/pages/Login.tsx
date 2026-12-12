import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Braces, Check, Eye, EyeOff, Inbox, KeyRound, LoaderCircle } from 'lucide-react';
import { useAuth } from '../App';
import { ErrorNotice } from '../components/Feedback';
import { LogoFull } from '../components/Logo';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input, Label } from '../components/ui/input';
import { ApiError, api } from '../lib/api';

export default function Login() {
  const [key, setKey] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { authed, setAuthed } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const previous = location.state?.from;
  const redirect = previous?.pathname?.startsWith('/apps') ? previous.pathname + (previous.search || '') : '/apps';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!key.trim() || loading) return;
    setLoading(true);
    setError('');
    try {
      await api.login(key.trim());
      setAuthed(true);
      navigate(redirect, { replace: true });
    } catch (error) {
      setError(error instanceof ApiError ? error.message : 'Unable to connect. Try again.');
    } finally {
      setLoading(false);
    }
  }

  if (authed) return <Navigate to={redirect} replace />;

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
      <main className="flex min-h-dvh flex-col bg-card px-6 py-6 sm:px-10 sm:py-8">
        <a href="https://www.inbounce.app/" className="w-fit" aria-label="Inbounce website"><LogoFull size={34} /></a>
        <div className="mx-auto flex w-full max-w-[390px] flex-1 flex-col justify-center py-14">
          <span className="mb-6 grid size-12 place-items-center rounded-lg bg-accent text-primary"><KeyRound className="size-5" /></span>
          <h1 className="page-title">Admin sign-in</h1>
          <p className="page-description">Enter your admin key to open your workspace.</p>
          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="admin-key">Admin key</Label>
              <div className="relative">
                <Input id="admin-key" type={visible ? 'text' : 'password'} value={key} onChange={(event) => setKey(event.target.value)} autoComplete="current-password" spellCheck={false} placeholder="Enter your admin key" className="h-12 pr-12" required aria-invalid={Boolean(error)} />
                <Button type="button" variant="ghost" size="icon" aria-label={visible ? 'Hide admin key' : 'Show admin key'} aria-pressed={visible} className="absolute right-1.5 top-1.5" onClick={() => setVisible(!visible)}>
                  {visible ? <EyeOff /> : <Eye />}
                </Button>
              </div>
            </div>
            <ErrorNotice message={error} />
            <Button type="submit" size="lg" className="w-full justify-between" disabled={loading || !key.trim()}>
              {loading ? 'Signing in…' : 'Sign in'} {loading ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}
            </Button>
          </form>
        </div>
        <a className="w-fit text-sm text-muted-foreground hover:text-primary" href="https://www.inbounce.app/">Back to Inbounce</a>
      </main>

      <aside className="dashboard-grid hidden items-center justify-center border-l bg-canvas p-12 lg:flex" aria-hidden="true">
        <div className="w-full max-w-[410px]">
          <div className="font-display text-[3.25rem] font-semibold leading-[0.98] tracking-[-0.065em] text-foreground">From form<br />to <span className="text-primary">inbox.</span></div>
          <div className="mt-9 space-y-2">
            <Card className="flex items-center gap-3 p-3.5">
              <span className="grid size-9 place-items-center rounded-md bg-secondary text-primary"><Braces className="size-4" /></span>
              <span className="font-mono text-xs font-medium"><span className="text-primary">POST</span> /submit/{'<slug>'}</span>
              <span className="ml-auto flex items-center gap-1.5 rounded-full bg-signal-surface px-2.5 py-1 font-mono text-[11px] text-signal"><Check className="size-3.5" /> Validated</span>
            </Card>
            <div className="ml-8 h-6 border-l-2 border-dashed border-primary/35" />
            <Card className="flex items-center gap-3 p-3.5">
              <span className="grid size-9 place-items-center rounded-md bg-secondary text-primary"><Inbox className="size-4" /></span>
              <span className="font-medium">Submission received</span>
            </Card>
          </div>
        </div>
      </aside>
    </div>
  );
}

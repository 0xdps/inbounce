import { useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, Check, ClipboardList, Copy, LoaderCircle, type LucideIcon } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './ui/button';

export function FormIcon({ icon: Icon = ClipboardList, className }: { icon?: LucideIcon; className?: string }) {
  return <span aria-hidden="true" className={cn('grid size-10 shrink-0 place-items-center rounded-md bg-accent text-primary', className)}><Icon className="size-5" strokeWidth={1.65} /></span>;
}

export function EmptyState({ icon: Icon, title, description, action }: { icon?: LucideIcon; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex min-h-52 flex-col items-center justify-center gap-3 p-7 text-center">
      <FormIcon icon={Icon} className="size-11" />
      <div>
        <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function ErrorNotice({ message, className }: { message: string; className?: string }) {
  if (!message) return null;
  return <div role="alert" className={cn('flex items-start gap-2.5 rounded-md border border-destructive/25 bg-destructive/5 px-3.5 py-3 text-sm text-destructive', className)}>
    <AlertCircle className="mt-0.5 size-4 shrink-0" /><span>{message}</span>
  </div>;
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <div role="status" className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
    <LoaderCircle className="size-4 animate-spin" /> {label}
  </div>;
}

export function CopyButton({ value, label = 'Copy', className }: { value: string; label?: string; className?: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  useEffect(() => {
    setStatus('idle');
  }, [value]);
  useEffect(() => {
    if (status === 'idle') return;
    const timeout = window.setTimeout(() => setStatus('idle'), 2300);
    return () => window.clearTimeout(timeout);
  }, [status]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  }
  return <Button type="button" onClick={() => void copy()} variant="outline" size="sm" className={className}>
    {status === 'copied' ? <Check /> : <Copy />} <span aria-live="polite">{status === 'copied' ? 'Copied' : status === 'error' ? 'Copy failed' : label}</span>
  </Button>;
}

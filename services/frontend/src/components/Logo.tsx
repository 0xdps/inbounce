import { cn } from '../lib/utils';

export function LogoMark({ size = 32 }: { size?: number }) {
  return <img src="/favicon.svg" alt="" aria-hidden="true" width={size} height={size} className="shrink-0" />;
}

export function LogoFull({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={size} />
      <span className="font-display text-[1.45rem] font-bold leading-none tracking-[-0.06em]">inbounce<span className="text-primary">.</span></span>
    </span>
  );
}

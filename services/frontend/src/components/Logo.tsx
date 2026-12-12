import { CornerDownRight } from 'lucide-react';
import { cn } from '../lib/utils';

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <span aria-hidden="true" className="inline-grid shrink-0 place-items-center rounded-[29%] bg-primary text-primary-foreground" style={{ width: size, height: size }}>
      <CornerDownRight size={size * 0.65} strokeWidth={2.5} />
    </span>
  );
}

export function LogoFull({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={size} />
      <span className="font-display text-[1.45rem] font-bold leading-none tracking-[-0.06em]">inbounce<span className="text-primary">.</span></span>
    </span>
  );
}

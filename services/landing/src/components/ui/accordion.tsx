import type { ComponentProps } from 'react';
import * as AccordionPrimitive from '@radix-ui/react-accordion';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

export const Accordion = AccordionPrimitive.Root;

export function AccordionItem({ className, ...props }: ComponentProps<typeof AccordionPrimitive.Item>) {
  return <AccordionPrimitive.Item className={cn('border-b', className)} {...props} />;
}

export function AccordionTrigger({ className, children, ...props }: ComponentProps<typeof AccordionPrimitive.Trigger>) {
  return <AccordionPrimitive.Header className="flex"><AccordionPrimitive.Trigger
    className={cn('flex w-full flex-1 items-center justify-between gap-4 rounded-sm py-5 text-left text-base font-medium transition-colors hover:text-primary [&[data-state=open]>svg]:rotate-180', className)}
    {...props}
  >{children}<ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform" /></AccordionPrimitive.Trigger></AccordionPrimitive.Header>;
}

export function AccordionContent({ className, children, ...props }: ComponentProps<typeof AccordionPrimitive.Content>) {
  return <AccordionPrimitive.Content className={cn('pb-5 pr-6 text-sm leading-relaxed text-muted-foreground sm:text-base', className)} {...props}>{children}</AccordionPrimitive.Content>;
}

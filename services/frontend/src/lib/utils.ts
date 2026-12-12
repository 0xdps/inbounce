import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function parseOrigins(input: string) {
  return [...new Set(input.split(/[\n,]/).map((origin) => origin.trim()).filter(Boolean))];
}

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, parseISO, isValid } from 'date-fns';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-4);
  return `${prefix}-${ts}${rand}`;
}

export function formatDisplayDate(
  isoString: string | undefined,
  pattern: string = 'dd MMM yyyy'
): string {
  if (!isoString) return '—';
  try {
    const d = isoString.length === 10 ? parseISO(`${isoString}T00:00:00`) : parseISO(isoString);
    if (!isValid(d)) return isoString;
    return format(d, pattern);
  } catch {
    return isoString;
  }
}

export function formatDisplayDateTime(isoString: string | undefined): string {
  if (!isoString) return '—';
  try {
    const d = parseISO(isoString);
    if (!isValid(d)) return isoString;
    return format(d, 'dd MMM yyyy, HH:mm');
  } catch {
    return isoString;
  }
}

export function formatCurrency(amount: number, currency: 'INR' | 'USD' = 'INR'): string {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

export function slugifyKey(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'field';
}

export function nextRefCode(prefix: string, existingCodes: string[], startAt = 1001): string {
  let maxNum = startAt - 1;
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  for (const code of existingCodes) {
    const m = code.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${maxNum + 1}`;
}

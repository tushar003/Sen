import type { Paise } from './types';

/** Largest amount accepted from input: ₹99,99,99,999.99 (just under ₹100 crore). */
export const MAX_PAISE: Paise = 99_99_99_999_99;

/**
 * Parse what the user typed into integer paise, without ever going through a float.
 * Accepts digits with an optional decimal point and at most 2 decimals; spaces,
 * commas and a leading ₹ are ignored. Returns null for anything else, including
 * negative numbers and amounts above MAX_PAISE.
 */
export function parsePaise(input: string): Paise | null {
  const s = input.replace(/[\s,]/g, '').replace(/^₹/, '');
  const m = /^(\d*)(?:\.(\d{0,2}))?$/.exec(s);
  if (!m) return null;
  const [, whole, frac = ''] = m;
  if (whole === '' && frac === '') return null;
  if (whole.length > 12) return null;
  const paise = Number(whole || '0') * 100 + Number(frac.padEnd(2, '0'));
  return paise > MAX_PAISE ? null : paise;
}

/** Group a string of digits the Indian way: 1,23,45,678. */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',');
  return `${rest},${last3}`;
}

/** Format paise as INR for display: ₹1,00,000.00 and −₹670.00. */
export function formatINR(paise: Paise): string {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`formatINR expects integer paise, got ${paise}`);
  }
  const abs = Math.abs(paise);
  const rupees = groupIndian(String(Math.floor(abs / 100)));
  const frac = String(abs % 100).padStart(2, '0');
  return `${paise < 0 ? '−' : ''}₹${rupees}.${frac}`;
}

/** Sum amounts in paise. */
export function sumPaise(items: readonly { amount: Paise }[]): Paise {
  return items.reduce((total, item) => total + item.amount, 0);
}

/**
 * Clean up what is being typed into an amount box: keep digits and one decimal
 * point, at most 2 decimals and 8 digits of rupees (₹9,99,99,999.99).
 */
export function sanitizeAmountInput(raw: string): string {
  let v = raw.replace(/[^0-9.]/g, '');
  const dot = v.indexOf('.');
  if (dot >= 0) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '').slice(0, 2);
  const [whole, frac] = v.split('.');
  return whole.slice(0, 8) + (frac !== undefined ? `.${frac}` : '');
}

/** Paise as the text an amount box shows when editing: 284050 → "2840.50", 125000 → "1250". */
export function paiseToInput(paise: Paise): string {
  const rupees = Math.floor(paise / 100);
  const frac = paise % 100;
  return frac === 0 ? String(rupees) : `${rupees}.${String(frac).padStart(2, '0')}`;
}

/**
 * A short amount for chart labels, the Indian way: ₹850, ₹3.1k, ₹92.6k,
 * ₹1.5L (lakh), ₹2.1Cr (crore). Rounded to one decimal, trailing .0 dropped.
 */
export function formatCompactINR(paise: Paise): string {
  const rupees = Math.abs(paise) / 100;
  const sign = paise < 0 ? '−' : '';
  const short = (n: number, unit: string) => `${sign}₹${(Math.round(n * 10) / 10).toString()}${unit}`;
  if (rupees >= 1_00_00_000) return short(rupees / 1_00_00_000, 'Cr');
  if (rupees >= 1_00_000) return short(rupees / 1_00_000, 'L');
  if (rupees >= 1_000) return short(rupees / 1_000, 'k');
  return `${sign}₹${Math.round(rupees)}`;
}

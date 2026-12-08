export interface LicenceDisc {
  registration: string;
  description: string; // make and model
  expiry: string; // yyyy-mm-dd
}

const DATE = /^(\d{4})[-/](\d{2})[-/](\d{2})$/;

/** Returns yyyy-mm-dd, or '' when the text is not a real date. */
function readDate(text: string): string {
  const m = DATE.exec(text);
  if (!m) return '';
  const [y, mo, d] = m.slice(1).map(Number);
  const date = new Date(y, mo - 1, d);
  return date.getMonth() === mo - 1 && date.getDate() === d ? `${m[1]}-${m[2]}-${m[3]}` : '';
}

/** "TOYOTA QUANTUM" -> "Toyota Quantum", leaving short names such as BMW and VW alone. */
function tidyName(text: string): string {
  return text.replace(/[A-Z]{4,}/g, w => w[0] + w.slice(1).toLowerCase());
}

/**
 * Reads the text in the barcode on a South African licence disc, for example:
 * %MVL1CC12%0153%4025M09C%1%4025045HYS%ABC123GP%HTM540W%Minibus%TOYOTA%QUANTUM%White / Wit%<VIN>%<engine>%2027-06-30%
 * The fields up to the expiry date are in a fixed order, so count back from it.
 * Returns null for any other barcode.
 */
export function parseLicenceDisc(text: string): LicenceDisc | null {
  const fields = text.split('%').map(f => f.trim());
  if (!fields.some(f => f.startsWith('MVL'))) return null;
  const last = fields.findLastIndex(f => DATE.test(f));
  if (last < 9) return null;
  const expiry = readDate(fields[last]);
  const registration = fields[last - 8].toUpperCase();
  if (!expiry || !registration) return null;
  return { registration, description: tidyName([fields[last - 5], fields[last - 4]].filter(Boolean).join(' ')), expiry };
}

/** Compares registrations however they were typed: "ABC 123 GP" and "abc123gp" are the same taxi. */
export function sameRegistration(a: string, b: string): boolean {
  const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return plain(a) !== '' && plain(a) === plain(b);
}

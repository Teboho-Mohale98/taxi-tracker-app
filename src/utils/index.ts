import type { FeeType, Vehicle } from '../types';

const currency = new Intl.NumberFormat('en-ZA', { style: 'currency', currency: 'ZAR' });

export function formatCurrency(amount: number): string {
  return currency.format(Number.isFinite(amount) ? amount : 0);
}

/** Parses a yyyy-mm-dd string as a local date (new Date('2026-01-05') would be UTC). */
export function parseDate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDate(value: string | Date): string {
  const d = typeof value === 'string' ? parseDate(value) : value;
  return d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** yyyy-mm-dd in local time. */
export function toDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function today(): string {
  return toDateInput(new Date());
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function getStartOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  d.setHours(0, 0, 0, 0);
  return d;
}

/** True when yyyy-mm-dd `value` falls between `from` and `to` (inclusive, both yyyy-mm-dd). */
export function inRange(value: string, from: string, to: string): boolean {
  return value >= from && value <= to;
}

export function kmSinceService(v: Vehicle): number {
  return v.odometerKm - v.lastServiceKm;
}

export function isServiceDue(v: Vehicle, intervalKm: number): boolean {
  return kmSinceService(v) >= intervalKm;
}

export function kmUntilService(v: Vehicle, intervalKm: number): number {
  return intervalKm - kmSinceService(v);
}

export type ExpiryStatus = 'expired' | 'soon' | 'ok' | 'unknown';

export const EXPIRY_WARNING_DAYS = 30;

export function daysUntil(value: string): number {
  const ms = parseDate(value).getTime() - parseDate(today()).getTime();
  return Math.round(ms / 86_400_000);
}

export function expiryStatus(value: string): ExpiryStatus {
  if (!value) return 'unknown';
  const days = daysUntil(value);
  if (days < 0) return 'expired';
  if (days <= EXPIRY_WARNING_DAYS) return 'soon';
  return 'ok';
}

export const COMPLIANCE_FIELDS = [
  { key: 'licenceDiscExpiry', label: 'Licence disc' },
  { key: 'roadworthyExpiry', label: 'Roadworthy' },
  { key: 'insuranceExpiry', label: 'Insurance' },
  { key: 'operatingPermitExpiry', label: 'Operating permit' },
] as const;

export interface ComplianceAlert {
  vehicle: Vehicle;
  label: string;
  date: string;
  status: 'expired' | 'soon';
  days: number;
}

export function complianceAlerts(vehicles: Vehicle[]): ComplianceAlert[] {
  const alerts: ComplianceAlert[] = [];
  for (const vehicle of vehicles) {
    for (const field of COMPLIANCE_FIELDS) {
      const date = vehicle[field.key];
      const status = expiryStatus(date);
      if (status === 'expired' || status === 'soon') {
        alerts.push({ vehicle, label: field.label, date, status, days: daysUntil(date) });
      }
    }
  }
  return alerts.sort((a, b) => a.days - b.days);
}

export function expiryText(days: number): string {
  if (days < 0) return `expired ${-days} day${days === -1 ? '' : 's'} ago`;
  if (days === 0) return 'expires today';
  return `expires in ${days} day${days === 1 ? '' : 's'}`;
}

export const FEE_TYPES: { value: FeeType; label: string }[] = [
  { value: 'rank', label: 'Rank fee' },
  { value: 'association', label: 'Association fee' },
  { value: 'insurance', label: 'Insurance premium' },
  { value: 'tracking', label: 'Tracking' },
  { value: 'finance', label: 'Vehicle finance' },
  { value: 'other', label: 'Other' },
];

export function feeLabel(type: FeeType): string {
  return FEE_TYPES.find(f => f.value === type)?.label ?? type;
}

export const MAINTENANCE_TYPES = [
  'Service',
  'Oil change',
  'Brake pads',
  'Brake fluid',
  'Tyres',
  'Rear wheel liners',
  'Clutch',
  'Suspension',
  'Battery',
  'Panel beating',
  'Other',
];

/** Builds a CSV string, quoting every cell so commas and quotes in notes are safe. */
export function toCsv(rows: (string | number)[][]): string {
  return rows
    .map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
}

export function downloadFile(filename: string, content: string, type: string): void {
  // BOM so Excel opens the CSV as UTF-8.
  const blob = new Blob(['﻿' + content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Parses a number input; returns NaN for empty input so validation can catch it. */
export function num(value: string): number {
  return value.trim() === '' ? NaN : Number(value);
}

export function errorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const known: Record<string, string> = {
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/wrong-password': 'Incorrect email or password.',
    'auth/user-not-found': 'No account found with that email.',
    'auth/email-already-in-use': 'An account with that email already exists. Try signing in.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/invalid-email': 'That email address is not valid.',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
    'auth/popup-closed-by-user': 'Sign-in was cancelled.',
    'auth/network-request-failed': 'No internet connection. Please try again.',
    'auth/operation-not-allowed': 'This sign-in method is not enabled yet.',
    'permission-denied': 'You do not have permission to do that.',
    unavailable: 'You are offline. Changes will sync when you reconnect.',
  };
  if (known[code]) return known[code];
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

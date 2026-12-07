import type { DailyEntry, Driver, Fee, MaintenanceRecord, Vehicle } from '../types';
import { addDays, getStartOfWeek, inRange, toDateInput } from './index';

export interface Period { from: string; to: string; label: string }

export type PresetKey = 'this-week' | 'last-week' | 'this-month' | 'last-month' | 'last-30' | 'this-year' | 'custom';

export const PRESETS: { key: PresetKey; label: string }[] = [
  { key: 'this-week', label: 'This week' },
  { key: 'last-week', label: 'Last week' },
  { key: 'this-month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
  { key: 'last-30', label: 'Last 30 days' },
  { key: 'this-year', label: 'This year' },
  { key: 'custom', label: 'Custom' },
];

export function presetPeriod(key: Exclude<PresetKey, 'custom'>, now = new Date()): Period {
  const label = PRESETS.find(p => p.key === key)!.label;
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (key) {
    case 'this-week': {
      const s = getStartOfWeek(now);
      return { from: toDateInput(s), to: toDateInput(addDays(s, 6)), label };
    }
    case 'last-week': {
      const s = addDays(getStartOfWeek(now), -7);
      return { from: toDateInput(s), to: toDateInput(addDays(s, 6)), label };
    }
    case 'this-month':
      return { from: toDateInput(new Date(y, m, 1)), to: toDateInput(new Date(y, m + 1, 0)), label };
    case 'last-month':
      return { from: toDateInput(new Date(y, m - 1, 1)), to: toDateInput(new Date(y, m, 0)), label };
    case 'last-30':
      return { from: toDateInput(addDays(now, -29)), to: toDateInput(now), label };
    case 'this-year':
      return { from: toDateInput(new Date(y, 0, 1)), to: toDateInput(new Date(y, 11, 31)), label };
  }
}

/** Petrol/diesel and other expenses the driver paid from the fares during the day. */
export function dayExpenses(e: Pick<DailyEntry, 'fuelCost' | 'otherExpenses'>): number {
  return e.fuelCost + (e.otherExpenses ?? 0);
}

export interface Totals {
  takings: number; // everything made: hard cash plus the day's expenses
  cashIn: number; // hard cash handed over
  target: number;
  shortfall: number;
  fuel: number;
  otherExpenses: number;
  maintenance: number;
  fees: number;
  costs: number;
  net: number;
  daysWorked: number;
}

function totals(entries: DailyEntry[], maintenance: MaintenanceRecord[], fees: Fee[]): Totals {
  const cashIn = entries.reduce((s, e) => s + e.cashBrought, 0);
  const target = entries.reduce((s, e) => s + (e.target || 0), 0);
  const shortfall = entries.reduce((s, e) => s + Math.max(0, (e.target || 0) - e.cashBrought), 0);
  const fuel = entries.reduce((s, e) => s + e.fuelCost, 0);
  const otherExpenses = entries.reduce((s, e) => s + (e.otherExpenses ?? 0), 0);
  const takings = cashIn + fuel + otherExpenses;
  const maint = maintenance.reduce((s, m) => s + m.cost, 0);
  const fee = fees.reduce((s, f) => s + f.amount, 0);
  const costs = fuel + otherExpenses + maint + fee;
  return {
    takings, cashIn, target, shortfall, fuel, otherExpenses, maintenance: maint, fees: fee, costs,
    // The day's expenses already came out of the fares, so this equals cashIn - maintenance - fees.
    net: takings - costs,
    daysWorked: new Set(entries.map(e => `${e.driverId}|${e.date}`)).size,
  };
}

export interface FleetReport {
  period: Period;
  entries: DailyEntry[];
  maintenance: MaintenanceRecord[];
  fees: Fee[];
  totals: Totals;
  byVehicle: { vehicle: Vehicle; totals: Totals }[];
  byDriver: { driver: Driver; totals: Totals }[];
  sharedFees: number; // fees not tied to one taxi
}

export function buildReport(
  period: Period,
  data: { vehicles: Vehicle[]; drivers: Driver[]; entries: DailyEntry[]; maintenance: MaintenanceRecord[]; fees: Fee[] },
): FleetReport {
  const entries = data.entries.filter(e => inRange(e.date, period.from, period.to));
  const maintenance = data.maintenance.filter(m => inRange(m.date, period.from, period.to));
  const fees = data.fees.filter(f => inRange(f.date, period.from, period.to));

  const vehicleIds = new Set([...entries.map(e => e.vehicleId), ...maintenance.map(m => m.vehicleId), ...fees.map(f => f.vehicleId)]);
  const byVehicle = data.vehicles
    .filter(v => v.isActive || vehicleIds.has(v.id))
    .map(vehicle => ({
      vehicle,
      totals: totals(
        entries.filter(e => e.vehicleId === vehicle.id),
        maintenance.filter(m => m.vehicleId === vehicle.id),
        fees.filter(f => f.vehicleId === vehicle.id),
      ),
    }))
    .sort((a, b) => b.totals.net - a.totals.net);

  const driverIds = new Set(entries.map(e => e.driverId));
  const byDriver = data.drivers
    .filter(d => d.isActive || driverIds.has(d.id))
    .map(driver => ({ driver, totals: totals(entries.filter(e => e.driverId === driver.id), [], []) }))
    .sort((a, b) => b.totals.cashIn - a.totals.cashIn);

  return {
    period, entries, maintenance, fees,
    totals: totals(entries, maintenance, fees),
    byVehicle, byDriver,
    sharedFees: fees.filter(f => !f.vehicleId).reduce((s, f) => s + f.amount, 0),
  };
}

/** Hard cash and day's expenses per day across the period, for charts. */
export function dailySeries(entries: DailyEntry[], period: Period): { date: string; cashIn: number; expenses: number }[] {
  const out: { date: string; cashIn: number; expenses: number }[] = [];
  const [fy, fm, fd] = period.from.split('-').map(Number);
  for (let d = new Date(fy, fm - 1, fd); toDateInput(d) <= period.to; d = addDays(d, 1)) {
    const key = toDateInput(d);
    const day = entries.filter(e => e.date === key);
    out.push({ date: key, cashIn: day.reduce((s, e) => s + e.cashBrought, 0), expenses: day.reduce((s, e) => s + dayExpenses(e), 0) });
  }
  return out;
}

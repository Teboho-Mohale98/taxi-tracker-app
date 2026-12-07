import { useState } from 'react';
import type { FuelType } from '../types';
import { FieldError } from './Modal';
import { formatCurrency, num, today } from '../utils';

/** What the form produces; amounts are parsed and blank ones are 0. */
export interface EntryValues {
  driverId: string;
  vehicleId: string;
  date: string;
  cashBrought: number;
  fuelCost: number;
  fuelType: FuelType;
  otherExpenses: number;
  otherExpensesNote: string;
  odometerKm: number;
  notes: string;
}

interface EntryFormProps {
  initial?: Partial<EntryValues>;
  /** Leave out on a driver's own form. */
  drivers?: { id: string; name: string; vehicleId: string }[];
  vehicles: { id: string; registration: string; odometerKm?: number; lastServiceKm?: number }[];
  targetFor: (driverId: string) => number;
  hideTarget?: boolean;
  todayOnly?: boolean;
  submitLabel: string;
  onSubmit: (values: EntryValues) => Promise<unknown>;
  onCancel?: () => void;
}

// Same limits as firestore.rules.
const MAX_AMOUNT = 1_000_000;
const MAX_KM = 10_000_000;

export function EntryForm({ initial, drivers, vehicles, targetFor, hideTarget, todayOnly, submitLabel, onSubmit, onCancel }: EntryFormProps) {
  const text = (n?: number) => (n ? String(n) : '');
  const [form, setForm] = useState(() => ({
    driverId: initial?.driverId ?? '',
    vehicleId: initial?.vehicleId ?? '',
    date: initial?.date ?? today(),
    cashBrought: initial?.cashBrought === undefined ? '' : String(initial.cashBrought),
    fuelCost: text(initial?.fuelCost),
    fuelType: initial?.fuelType ?? ('diesel' as FuelType),
    otherExpenses: text(initial?.otherExpenses),
    otherExpensesNote: initial?.otherExpensesNote ?? '',
    odometerKm: text(initial?.odometerKm),
    notes: initial?.notes ?? '',
  }));
  type Form = typeof form;
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [busy, setBusy] = useState(false);

  const date = todayOnly ? today() : form.date;
  const vehicle = vehicles.find(v => v.id === form.vehicleId);
  const cash = num(form.cashBrought) || 0;
  const expenses = (num(form.fuelCost) || 0) + (num(form.otherExpenses) || 0);
  const target = targetFor(form.driverId);
  const shortfall = Math.max(0, target - cash);

  const chooseDriver = (driverId: string) => {
    const assigned = drivers?.find(d => d.id === driverId)?.vehicleId;
    setForm({ ...form, driverId, vehicleId: vehicles.some(v => v.id === assigned) ? assigned! : form.vehicleId });
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e: typeof errors = {};
    const optional = (v: string) => (v === '' ? 0 : num(v));
    const bad = (n: number, max = MAX_AMOUNT) => !Number.isFinite(n) || n < 0 || n >= max;
    const values: EntryValues = {
      driverId: form.driverId, vehicleId: form.vehicleId, date, fuelType: form.fuelType,
      cashBrought: num(form.cashBrought), fuelCost: optional(form.fuelCost), otherExpenses: optional(form.otherExpenses),
      otherExpensesNote: form.otherExpensesNote.trim(), odometerKm: optional(form.odometerKm), notes: form.notes.trim(),
    };
    if (drivers && !drivers.some(d => d.id === form.driverId)) e.driverId = 'Choose a driver.';
    if (!vehicle) e.vehicleId = 'Choose the taxi that was driven.';
    if (!date) e.date = 'Choose a date.';
    else if (date > today()) e.date = 'The date cannot be in the future.';
    if (bad(values.cashBrought)) e.cashBrought = 'Enter the hard cash brought in (0 if nothing).';
    if (bad(values.fuelCost)) e.fuelCost = 'Fuel cost must be zero or more.';
    if (bad(values.otherExpenses)) e.otherExpenses = 'Other expenses must be zero or more.';
    if (bad(values.odometerKm, MAX_KM)) e.odometerKm = 'Enter a valid odometer reading.';
    // An old entry may be from before the last service, so only check a changed reading.
    else if (values.odometerKm && values.odometerKm !== initial?.odometerKm && vehicle?.lastServiceKm && values.odometerKm < vehicle.lastServiceKm) {
      e.odometerKm = `Lower than the last service reading (${vehicle.lastServiceKm.toLocaleString()} km).`;
    }
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try { await onSubmit(values); } finally { setBusy(false); }
  };

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <form onSubmit={handleSubmit} noValidate className="entry-form">
      <div className={drivers ? 'form-row' : ''}>
        {drivers && (
          <div className="form-group">
            <label>Driver *
              <select name="driverId" value={form.driverId} onChange={e => chooseDriver(e.target.value)}>
                <option value="">Select driver</option>
                {drivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
            <FieldError message={errors.driverId} />
          </div>
        )}
        <div className="form-group">
          <label>Taxi *
            <select name="vehicleId" value={form.vehicleId} onChange={set('vehicleId')}>
              <option value="">Select taxi</option>
              {vehicles.map(v => <option key={v.id} value={v.id}>{v.registration}</option>)}
            </select>
          </label>
          <FieldError message={errors.vehicleId} />
        </div>
      </div>
      <div className="form-group">
        <label>Date *
          <input name="date" type="date" max={today()} value={date} onChange={set('date')} disabled={todayOnly} />
        </label>
        <FieldError message={errors.date} />
      </div>
      <div className="form-group">
        <label>Hard cash brought in (R) *
          <input name="cashBrought" type="number" inputMode="decimal" min="0" step="0.01" value={form.cashBrought} onChange={set('cashBrought')} />
        </label>
        <div className="field-hint">The physical cash handed over, after the day's expenses were paid.</div>
        <FieldError message={errors.cashBrought} />
      </div>
      <div className="form-row">
        <div className="form-group">
          <label>Petrol / diesel used (R)
            <input name="fuelCost" type="number" inputMode="decimal" min="0" step="0.01" value={form.fuelCost} onChange={set('fuelCost')} />
          </label>
          <FieldError message={errors.fuelCost} />
        </div>
        <div className="form-group">
          <label>Fuel type
            <select name="fuelType" value={form.fuelType} onChange={set('fuelType')}>
              <option value="diesel">Diesel</option>
              <option value="petrol">Petrol</option>
            </select>
          </label>
        </div>
      </div>
      <div className="form-row">
        <div className="form-group">
          <label>Other expenses used (R)
            <input name="otherExpenses" type="number" inputMode="decimal" min="0" step="0.01" value={form.otherExpenses} onChange={set('otherExpenses')} />
          </label>
          <div className="field-hint">Paid from the day's fares.{drivers && " Don't add these under Costs as well."}</div>
          <FieldError message={errors.otherExpenses} />
        </div>
        <div className="form-group">
          <label>What were they for?
            <input name="otherExpensesNote" maxLength={200} value={form.otherExpensesNote} onChange={set('otherExpensesNote')} placeholder="e.g. Car wash, rank fee" />
          </label>
        </div>
      </div>
      <div className="form-group">
        <label>Odometer at end of day (km)
          <input name="odometerKm" type="number" inputMode="numeric" min="0" value={form.odometerKm} onChange={set('odometerKm')} placeholder={vehicle?.odometerKm ? `Last: ${vehicle.odometerKm.toLocaleString()}` : ''} />
        </label>
        <FieldError message={errors.odometerKm} />
      </div>
      <div className="form-group">
        <label>Notes
          <textarea name="notes" rows={2} maxLength={1000} value={form.notes} onChange={set('notes')} placeholder="e.g. Short because of a flat tyre" />
        </label>
      </div>

      <div className="entry-preview">
        {!hideTarget && (
          <>
            <div><span>Target</span><strong>{target ? formatCurrency(target) : '—'}</strong></div>
            <div><span>Shortfall</span><strong className={shortfall > 0 ? 'text-error' : 'text-success'}>{target ? formatCurrency(shortfall) : '—'}</strong></div>
          </>
        )}
        <div><span>Day's expenses</span><strong>{formatCurrency(expenses)}</strong></div>
        <div><span>Total made</span><strong className="text-success">{formatCurrency(cash + expenses)}</strong></div>
      </div>

      {onCancel ? (
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
        </div>
      ) : (
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      )}
    </form>
  );
}

type Amounts = Pick<EntryValues, 'cashBrought' | 'fuelCost' | 'fuelType' | 'odometerKm'> & Partial<Pick<EntryValues, 'otherExpenses' | 'otherExpensesNote'>>;

/** One line describing the money in an entry, shared by the owner's and driver's lists. */
export function EntryAmounts({ e }: { e: Amounts }) {
  return (
    <div className="entry-details">
      Hard cash <strong>{formatCurrency(e.cashBrought)}</strong>
      {' · '}Fuel {formatCurrency(e.fuelCost)} ({e.fuelType})
      {e.otherExpenses ? ` · Other ${formatCurrency(e.otherExpenses)}${e.otherExpensesNote ? ` (${e.otherExpensesNote})` : ''}` : ''}
      {' · '}Total made {formatCurrency(e.cashBrought + e.fuelCost + (e.otherExpenses ?? 0))}
      {e.odometerKm ? ` · ${e.odometerKm.toLocaleString()} km` : ''}
    </div>
  );
}

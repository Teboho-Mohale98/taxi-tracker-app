import { useMemo, useState } from 'react';
import type { FuelType } from '../types';
import { useData } from '../store/DataContext';
import { FieldError } from './Modal';
import { formatCurrency, formatDate, num, today } from '../utils';

const emptyForm = { driverId: '', vehicleId: '', date: today(), cashBrought: '', fuelCost: '', fuelType: 'diesel' as FuelType, odometerKm: '', notes: '' };
type Form = typeof emptyForm;

export function DailyEntries() {
  const { drivers, vehicles, entries, add, update, remove, save } = useData();
  const [form, setForm] = useState<Form>(emptyForm);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [busy, setBusy] = useState(false);
  const [filterDate, setFilterDate] = useState('');

  const activeDrivers = drivers.filter(d => d.isActive);
  const activeVehicles = vehicles.filter(v => v.isActive);
  const driver = drivers.find(d => d.id === form.driverId);
  const vehicle = vehicles.find(v => v.id === form.vehicleId);

  const cash = num(form.cashBrought) || 0;
  const fuel = num(form.fuelCost) || 0;
  const target = driver?.dailyTarget || 0;
  const shortfall = Math.max(0, target - cash);

  const chooseDriver = (driverId: string) => {
    const d = drivers.find(x => x.id === driverId);
    setForm({ ...form, driverId, vehicleId: d?.vehicleId || form.vehicleId });
  };

  const validate = (): boolean => {
    const e: typeof errors = {};
    if (!driver) e.driverId = 'Choose a driver.';
    if (!vehicle) e.vehicleId = 'Choose the taxi that was driven.';
    if (!form.date) e.date = 'Choose a date.';
    else if (form.date > today()) e.date = 'The date cannot be in the future.';
    const c = num(form.cashBrought);
    if (!Number.isFinite(c) || c < 0) e.cashBrought = 'Enter the cash brought in (0 if nothing).';
    const f = form.fuelCost === '' ? 0 : num(form.fuelCost);
    if (!Number.isFinite(f) || f < 0) e.fuelCost = 'Fuel cost must be zero or more.';
    if (form.odometerKm !== '') {
      const o = num(form.odometerKm);
      if (!Number.isFinite(o) || o < 0) e.odometerKm = 'Enter a valid odometer reading.';
      else if (vehicle && o < vehicle.lastServiceKm) e.odometerKm = `Lower than the last service reading (${vehicle.lastServiceKm.toLocaleString()} km).`;
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate() || !driver || !vehicle) return;
    const duplicate = entries.some(e => e.driverId === driver.id && e.date === form.date);
    if (duplicate && !confirm(`${driver.name} already has an entry for ${formatDate(form.date)}. Add another one?`)) return;

    const odometerKm = form.odometerKm === '' ? 0 : num(form.odometerKm);
    setBusy(true);
    const ok = await save(async () => {
      const result = await add('daily_entries', {
        driverId: driver.id,
        driverName: driver.name,
        vehicleId: vehicle.id,
        vehicleReg: vehicle.registration,
        date: form.date,
        target,
        cashBrought: num(form.cashBrought),
        fuelCost: form.fuelCost === '' ? 0 : num(form.fuelCost),
        fuelType: form.fuelType,
        odometerKm,
        notes: form.notes.trim(),
        createdAt: new Date().toISOString(),
      });
      if (odometerKm > vehicle.odometerKm) await update('vehicles', vehicle.id, { odometerKm });
      return result;
    }, shortfall > 0 ? `Entry saved — ${driver.name} is ${formatCurrency(shortfall)} short` : 'Entry saved');
    setBusy(false);
    if (ok) {
      setForm({ ...emptyForm, date: form.date, fuelType: form.fuelType });
      setErrors({});
    }
  };

  const handleDelete = (id: string) => {
    if (!confirm('Delete this entry? This cannot be undone.')) return;
    save(() => remove('daily_entries', id), 'Entry deleted');
  };

  const shown = useMemo(
    () => (filterDate ? entries.filter(e => e.date === filterDate) : entries.slice(0, 30)),
    [entries, filterDate],
  );

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <div className="screen-header"><h2>Daily Cash-In</h2></div>

      <div className="two-col">
        <div className="card form-card">
          <h3>Capture today's takings</h3>
          {activeDrivers.length === 0 ? (
            <div className="empty-state"><p>Add a driver under <strong>Fleet</strong> before capturing entries.</p></div>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              <div className="form-row">
                <div className="form-group">
                  <label>Driver *</label>
                  <select value={form.driverId} onChange={e => chooseDriver(e.target.value)}>
                    <option value="">Select driver</option>
                    {activeDrivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                  <FieldError message={errors.driverId} />
                </div>
                <div className="form-group">
                  <label>Taxi *</label>
                  <select value={form.vehicleId} onChange={set('vehicleId')}>
                    <option value="">Select taxi</option>
                    {activeVehicles.map(v => <option key={v.id} value={v.id}>{v.registration}</option>)}
                  </select>
                  <FieldError message={errors.vehicleId} />
                </div>
              </div>
              <div className="form-group">
                <label>Date *</label>
                <input type="date" max={today()} value={form.date} onChange={set('date')} />
                <FieldError message={errors.date} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Cash brought in (R) *</label>
                  <input type="number" inputMode="decimal" min="0" step="0.01" value={form.cashBrought} onChange={set('cashBrought')} />
                  <FieldError message={errors.cashBrought} />
                </div>
                <div className="form-group">
                  <label>Fuel paid (R)</label>
                  <input type="number" inputMode="decimal" min="0" step="0.01" value={form.fuelCost} onChange={set('fuelCost')} />
                  <FieldError message={errors.fuelCost} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Fuel type</label>
                  <select value={form.fuelType} onChange={set('fuelType')}>
                    <option value="diesel">Diesel</option>
                    <option value="petrol">Petrol</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Odometer at end of day (km)</label>
                  <input type="number" inputMode="numeric" min="0" value={form.odometerKm} onChange={set('odometerKm')} placeholder={vehicle ? `Last: ${vehicle.odometerKm.toLocaleString()}` : ''} />
                  <FieldError message={errors.odometerKm} />
                </div>
              </div>
              <div className="form-group">
                <label>Notes</label>
                <textarea rows={2} value={form.notes} onChange={set('notes')} placeholder="e.g. Short because of a flat tyre" />
              </div>

              <div className="entry-preview">
                <div><span>Target</span><strong>{target ? formatCurrency(target) : '—'}</strong></div>
                <div><span>Shortfall</span><strong className={shortfall > 0 ? 'text-error' : 'text-success'}>{target ? formatCurrency(shortfall) : '—'}</strong></div>
                <div><span>Net after fuel</span><strong className={cash - fuel >= 0 ? 'text-success' : 'text-error'}>{formatCurrency(cash - fuel)}</strong></div>
              </div>

              <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Saving…' : 'Save entry'}</button>
            </form>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h3>{filterDate ? `Entries on ${formatDate(filterDate)}` : 'Recent entries'}</h3>
            <div className="inline-filter">
              <input type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)} aria-label="Filter by date" />
              {filterDate && <button className="btn btn-small btn-ghost" onClick={() => setFilterDate('')}>Clear</button>}
            </div>
          </div>
          {shown.length === 0 ? (
            <div className="empty-state"><div className="empty-state-icon">📝</div><p>No entries {filterDate ? 'on this day' : 'yet'}.</p></div>
          ) : (
            shown.map(e => {
              const short = Math.max(0, (e.target || 0) - e.cashBrought);
              return (
                <div key={e.id} className="entry-item">
                  <div className="entry-info">
                    <h4>{e.driverName} <span className="muted">· {e.vehicleReg} · {formatDate(e.date)}</span></h4>
                    <div className="entry-details">
                      Cash in <strong>{formatCurrency(e.cashBrought)}</strong>
                      {' · '}Fuel {formatCurrency(e.fuelCost)} ({e.fuelType})
                      {e.odometerKm ? ` · ${e.odometerKm.toLocaleString()} km` : ''}
                    </div>
                    {e.target > 0 && (
                      <div className={`entry-details ${short > 0 ? 'text-error' : 'text-success'}`}>
                        {short > 0 ? `Short ${formatCurrency(short)} of ${formatCurrency(e.target)} target` : `Target of ${formatCurrency(e.target)} met`}
                      </div>
                    )}
                    {e.notes && <div className="entry-details muted">“{e.notes}”</div>}
                  </div>
                  <button className="icon-btn" onClick={() => handleDelete(e.id)} title="Delete entry" aria-label="Delete entry">🗑️</button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}

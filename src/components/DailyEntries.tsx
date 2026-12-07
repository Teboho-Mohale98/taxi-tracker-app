import { useMemo, useState } from 'react';
import type { DailyEntry, Submission } from '../types';
import { useData } from '../store/DataContext';
import { deleteEntry, rejectSubmission, saveEntry } from '../store/accessStore';
import { EntryAmounts, EntryForm, type EntryValues } from './EntryForm';
import { Modal } from './Modal';
import { formatCurrency, formatDate } from '../utils';

type Editing = { kind: 'entry'; item: DailyEntry } | { kind: 'submission'; item: Submission };

function toValues(e: DailyEntry | Submission): EntryValues {
  return {
    driverId: e.driverId, vehicleId: e.vehicleId, date: e.date, cashBrought: e.cashBrought, fuelCost: e.fuelCost, fuelType: e.fuelType,
    otherExpenses: e.otherExpenses ?? 0, otherExpensesNote: e.otherExpensesNote ?? '', odometerKm: e.odometerKm || 0, notes: e.notes ?? '',
  };
}

export function DailyEntries() {
  const { fleetId, drivers, vehicles, entries, pending, add, update, save } = useData();
  const [filterDate, setFilterDate] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  // A new key clears the capture form after a save, keeping the date and fuel type.
  const [fresh, setFresh] = useState<{ key: number; initial?: Partial<EntryValues> }>({ key: 0 });

  const activeDrivers = drivers.filter(d => d.isActive);
  const driverName = (id: string) => drivers.find(d => d.id === id)?.name ?? 'Unknown driver';
  const targetFor = (id: string) => drivers.find(d => d.id === id)?.dailyTarget || 0;
  const findVehicle = (id: string) => vehicles.find(v => v.id === id);
  const names = (v: EntryValues) => ({ driverName: driverName(v.driverId), vehicleReg: findVehicle(v.vehicleId)?.registration ?? '' });

  const okToDuplicate = (v: EntryValues, ignoreId?: string) =>
    !entries.some(e => e.id !== ignoreId && e.driverId === v.driverId && e.date === v.date)
    || confirm(`${driverName(v.driverId)} already has an entry for ${formatDate(v.date)}. Add another one?`);

  const message = (verb: string, v: EntryValues, target: number) => {
    const short = Math.max(0, target - v.cashBrought);
    return short > 0 ? `${verb} — ${driverName(v.driverId)} is ${formatCurrency(short)} short` : verb;
  };

  const create = async (v: EntryValues) => {
    if (!okToDuplicate(v)) return;
    const target = targetFor(v.driverId);
    const vehicle = findVehicle(v.vehicleId);
    const ok = await save(async () => {
      const result = await add('daily_entries', { ...v, ...names(v), target, createdAt: new Date().toISOString() });
      if (vehicle && v.odometerKm > vehicle.odometerKm) await update('vehicles', vehicle.id, { odometerKm: v.odometerKm });
      return result;
    }, message('Entry saved', v, target));
    if (ok) setFresh(f => ({ key: f.key + 1, initial: { date: v.date, fuelType: v.fuelType } }));
  };

  const odometerAfterEdit = (old: DailyEntry, v: EntryValues) => {
    const vehicle = findVehicle(v.vehicleId);
    if (!vehicle || !v.odometerKm || v.odometerKm === old.odometerKm) return undefined;
    if (v.odometerKm > vehicle.odometerKm) return { vehicleId: vehicle.id, km: v.odometerKm };
    // The taxi's reading came from this entry and was too high, so bring it back down.
    if (v.vehicleId === old.vehicleId && vehicle.odometerKm === old.odometerKm) {
      const others = entries.filter(e => e.id !== old.id && e.vehicleId === vehicle.id).map(e => e.odometerKm || 0);
      return { vehicleId: vehicle.id, km: Math.max(v.odometerKm, vehicle.lastServiceKm, ...others) };
    }
    return undefined;
  };

  const saveEdit = async (old: DailyEntry, v: EntryValues) => {
    if ((v.driverId !== old.driverId || v.date !== old.date) && !okToDuplicate(v, old.id)) return;
    // Keep the target from the day itself unless the entry moves to another driver.
    const target = v.driverId === old.driverId ? old.target || 0 : targetFor(v.driverId);
    const entry: DailyEntry = { ...old, ...v, ...names(v), target };
    if (await save(() => saveEntry(fleetId, entry, odometerAfterEdit(old, v)), message('Entry updated', v, target))) setEditing(null);
  };

  const confirmCash = async (s: Submission, v: EntryValues) => {
    if (!okToDuplicate(v)) return;
    const target = targetFor(v.driverId);
    const vehicle = findVehicle(v.vehicleId);
    const entry: DailyEntry = { ...v, ...names(v), id: s.id, target, createdAt: s.createdAt, fromDriver: true };
    const odometer = vehicle && v.odometerKm > vehicle.odometerKm ? { vehicleId: vehicle.id, km: v.odometerKm } : undefined;
    if (await save(() => saveEntry(fleetId, entry, odometer), message('Cash confirmed', v, target))) setEditing(null);
  };

  const reject = (s: Submission) => {
    if (!confirm(`Reject ${driverName(s.driverId)}'s amount for ${formatDate(s.date)}? It won't be counted, and the driver will see that it was rejected.`)) return;
    save(() => rejectSubmission(fleetId, s.id), 'Amount rejected');
  };

  const handleDelete = (e: DailyEntry) => {
    if (!confirm('Delete this entry? This cannot be undone.')) return;
    save(() => deleteEntry(fleetId, e), 'Entry deleted');
  };

  const shown = useMemo(
    () => (filterDate ? entries.filter(e => e.date === filterDate) : entries.slice(0, 30)),
    [entries, filterDate],
  );

  return (
    <>
      <div className="screen-header"><h2>Daily Cash-In</h2></div>

      {pending.length > 0 && (
        <div className="card">
          <h3>Waiting for you to confirm ({pending.length})</h3>
          <p className="muted small">Sent in by your drivers. Count the cash, then confirm. Nothing here is in your reports yet.</p>
          {pending.map(s => (
            <div key={s.id} className="entry-item pending-item">
              <div className="entry-info">
                <h4>{driverName(s.driverId)} <span className="muted">· {s.vehicleReg} · {formatDate(s.date)}</span></h4>
                <EntryAmounts e={s} />
                {s.notes && <div className="entry-details muted">“{s.notes}”</div>}
              </div>
              <div className="item-actions">
                <button className="btn btn-small btn-primary" onClick={() => confirmCash(s, toValues(s))}>Confirm</button>
                <button className="btn btn-small btn-secondary" onClick={() => setEditing({ kind: 'submission', item: s })}>Change</button>
                <button className="btn btn-small btn-ghost" onClick={() => reject(s)}>Reject</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="two-col">
        <div className="card form-card">
          <h3>Capture today's takings</h3>
          {activeDrivers.length === 0 ? (
            <div className="empty-state"><p>Add a driver under <strong>Fleet</strong> before capturing entries.</p></div>
          ) : (
            <EntryForm
              key={fresh.key}
              initial={fresh.initial}
              drivers={activeDrivers}
              vehicles={vehicles.filter(v => v.isActive)}
              targetFor={targetFor}
              submitLabel="Save entry"
              onSubmit={create}
            />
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
                    <EntryAmounts e={e} />
                    {e.target > 0 && (
                      <div className={`entry-details ${short > 0 ? 'text-error' : 'text-success'}`}>
                        {short > 0 ? `Short ${formatCurrency(short)} of ${formatCurrency(e.target)} target` : `Target of ${formatCurrency(e.target)} met`}
                      </div>
                    )}
                    {e.notes && <div className="entry-details muted">“{e.notes}”</div>}
                  </div>
                  <button className="btn btn-small btn-secondary" onClick={() => setEditing({ kind: 'entry', item: e })}>Edit</button>
                  <button className="icon-btn" onClick={() => handleDelete(e)} title="Delete entry" aria-label="Delete entry">🗑️</button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {editing && (
        <Modal title={editing.kind === 'entry' ? 'Edit entry' : 'Change and confirm'} onClose={() => setEditing(null)}>
          <EntryForm
            key={editing.item.id}
            initial={toValues(editing.item)}
            // Include a removed driver or taxi if the entry belongs to one. An
            // amount a driver sent in stays with that driver.
            drivers={drivers.filter(d => d.id === editing.item.driverId || (d.isActive && editing.kind === 'entry' && !editing.item.fromDriver))}
            vehicles={vehicles.filter(v => v.isActive || v.id === editing.item.vehicleId)}
            targetFor={id => (editing.kind === 'entry' && id === editing.item.driverId ? editing.item.target || 0 : targetFor(id))}
            submitLabel={editing.kind === 'entry' ? 'Save changes' : 'Confirm cash'}
            onSubmit={v => (editing.kind === 'entry' ? saveEdit(editing.item, v) : confirmCash(editing.item, v))}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}
    </>
  );
}

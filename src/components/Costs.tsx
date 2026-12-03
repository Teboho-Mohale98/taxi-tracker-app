import { useState } from 'react';
import type { FeeType } from '../types';
import { useData } from '../store/DataContext';
import { Modal, FieldError } from './Modal';
import { FEE_TYPES, MAINTENANCE_TYPES, feeLabel, formatCurrency, formatDate, num, parseDate, today } from '../utils';

type Tab = 'maintenance' | 'fees';

interface CostRow { id: string; date: string; title: string; sub: string; amount: number; notes: string }

function groupByMonth(rows: CostRow[]) {
  const groups = new Map<string, CostRow[]>();
  for (const r of rows) {
    const key = r.date.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()].sort(([a], [b]) => b.localeCompare(a));
}

function monthName(key: string) {
  return parseDate(`${key}-01`).toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' });
}

export function Costs() {
  const { vehicles, maintenance, fees, add, update, remove, save } = useData();
  const [tab, setTab] = useState<Tab>('maintenance');
  const [dialog, setDialog] = useState<Tab | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [mForm, setMForm] = useState({ vehicleId: '', type: 'Service', cost: '', date: today(), notes: '', resetService: true });
  const [fForm, setFForm] = useState({ vehicleId: '', type: 'rank' as FeeType, amount: '', date: today(), notes: '' });

  const activeVehicles = vehicles.filter(v => v.isActive);

  const openDialog = (t: Tab) => {
    setErrors({});
    if (t === 'maintenance') setMForm({ vehicleId: '', type: 'Service', cost: '', date: today(), notes: '', resetService: true });
    else setFForm({ vehicleId: '', type: 'rank', amount: '', date: today(), notes: '' });
    setDialog(t);
  };

  const submitMaintenance = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e: Record<string, string> = {};
    const vehicle = vehicles.find(v => v.id === mForm.vehicleId);
    const cost = num(mForm.cost);
    if (!vehicle) e.vehicleId = 'Choose a taxi.';
    if (!Number.isFinite(cost) || cost < 0) e.cost = 'Enter the cost.';
    if (!mForm.date) e.date = 'Choose a date.';
    else if (mForm.date > today()) e.date = 'The date cannot be in the future.';
    setErrors(e);
    if (Object.keys(e).length || !vehicle) return;

    setBusy(true);
    const ok = await save(async () => {
      const r = await add('maintenance', {
        vehicleId: vehicle.id, vehicleReg: vehicle.registration, type: mForm.type, cost,
        date: mForm.date, notes: mForm.notes.trim(), createdAt: new Date().toISOString(),
      });
      if (mForm.type === 'Service' && mForm.resetService) await update('vehicles', vehicle.id, { lastServiceKm: vehicle.odometerKm });
      return r;
    }, 'Maintenance saved');
    setBusy(false);
    if (ok) setDialog(null);
  };

  const submitFee = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e: Record<string, string> = {};
    const amount = num(fForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) e.amount = 'Enter the amount paid.';
    if (!fForm.date) e.date = 'Choose a date.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const vehicle = vehicles.find(v => v.id === fForm.vehicleId);

    setBusy(true);
    const ok = await save(() => add('fees', {
      vehicleId: vehicle?.id ?? '', vehicleReg: vehicle?.registration ?? '', type: fForm.type, amount,
      date: fForm.date, notes: fForm.notes.trim(), createdAt: new Date().toISOString(),
    }), 'Fee saved');
    setBusy(false);
    if (ok) setDialog(null);
  };

  const rows: CostRow[] = tab === 'maintenance'
    ? maintenance.map(m => ({ id: m.id, date: m.date, title: m.type, sub: m.vehicleReg, amount: m.cost, notes: m.notes }))
    : fees.map(f => ({ id: f.id, date: f.date, title: feeLabel(f.type), sub: f.vehicleReg || 'Whole fleet', amount: f.amount, notes: f.notes }));

  const handleDelete = (id: string) => {
    if (!confirm('Delete this record? This cannot be undone.')) return;
    save(() => remove(tab === 'maintenance' ? 'maintenance' : 'fees', id), 'Record deleted');
  };

  return (
    <>
      <div className="screen-header">
        <h2>Costs</h2>
        <button className="btn btn-primary" onClick={() => openDialog(tab)} disabled={tab === 'maintenance' && activeVehicles.length === 0}>
          + Add {tab === 'maintenance' ? 'maintenance' : 'fee'}
        </button>
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'maintenance'} className={tab === 'maintenance' ? 'active' : ''} onClick={() => setTab('maintenance')}>🔧 Maintenance</button>
        <button role="tab" aria-selected={tab === 'fees'} className={tab === 'fees' ? 'active' : ''} onClick={() => setTab('fees')}>🧾 Fees &amp; fixed costs</button>
      </div>

      {rows.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-state-icon">{tab === 'maintenance' ? '🔧' : '🧾'}</div>
          <p>{tab === 'maintenance'
            ? (activeVehicles.length ? 'No maintenance recorded yet.' : 'Add a taxi under Fleet first.')
            : 'No fees recorded yet. Add rank, association, insurance or finance payments here.'}</p>
        </div>
      ) : (
        groupByMonth(rows).map(([key, items]) => (
          <div key={key} className="card">
            <div className="card-head">
              <h3>{monthName(key)}</h3>
              <strong>{formatCurrency(items.reduce((s, i) => s + i.amount, 0))}</strong>
            </div>
            {items.map(i => (
              <div key={i.id} className="entry-item">
                <div className="entry-info">
                  <h4>{i.title} <span className="muted">· {i.sub} · {formatDate(i.date)}</span></h4>
                  {i.notes && <div className="entry-details muted">{i.notes}</div>}
                </div>
                <div className="entry-amount">{formatCurrency(i.amount)}</div>
                <button className="icon-btn" onClick={() => handleDelete(i.id)} title="Delete" aria-label="Delete">🗑️</button>
              </div>
            ))}
          </div>
        ))
      )}

      {dialog === 'maintenance' && (
        <Modal title="Add maintenance" onClose={() => setDialog(null)}>
          <form onSubmit={submitMaintenance} noValidate>
            <div className="form-group">
              <label>Taxi *</label>
              <select value={mForm.vehicleId} onChange={e => setMForm({ ...mForm, vehicleId: e.target.value })}>
                <option value="">Select taxi</option>
                {activeVehicles.map(v => <option key={v.id} value={v.id}>{v.registration}</option>)}
              </select>
              <FieldError message={errors.vehicleId} />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Type</label>
                <select value={mForm.type} onChange={e => setMForm({ ...mForm, type: e.target.value })}>
                  {MAINTENANCE_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Cost (R) *</label>
                <input type="number" inputMode="decimal" min="0" step="0.01" value={mForm.cost} onChange={e => setMForm({ ...mForm, cost: e.target.value })} />
                <FieldError message={errors.cost} />
              </div>
            </div>
            <div className="form-group">
              <label>Date *</label>
              <input type="date" max={today()} value={mForm.date} onChange={e => setMForm({ ...mForm, date: e.target.value })} />
              <FieldError message={errors.date} />
            </div>
            {mForm.type === 'Service' && (
              <label className="toggle">
                <input type="checkbox" checked={mForm.resetService} onChange={e => setMForm({ ...mForm, resetService: e.target.checked })} />
                Reset the service counter for this taxi
              </label>
            )}
            <div className="form-group">
              <label>Notes</label>
              <textarea rows={2} value={mForm.notes} onChange={e => setMForm({ ...mForm, notes: e.target.value })} placeholder="Workshop, parts, invoice number…" />
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}

      {dialog === 'fees' && (
        <Modal title="Add fee or fixed cost" onClose={() => setDialog(null)}>
          <form onSubmit={submitFee} noValidate>
            <div className="form-row">
              <div className="form-group">
                <label>Type</label>
                <select value={fForm.type} onChange={e => setFForm({ ...fForm, type: e.target.value as FeeType })}>
                  {FEE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Applies to</label>
                <select value={fForm.vehicleId} onChange={e => setFForm({ ...fForm, vehicleId: e.target.value })}>
                  <option value="">Whole fleet</option>
                  {activeVehicles.map(v => <option key={v.id} value={v.id}>{v.registration}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Amount (R) *</label>
                <input type="number" inputMode="decimal" min="0" step="0.01" value={fForm.amount} onChange={e => setFForm({ ...fForm, amount: e.target.value })} />
                <FieldError message={errors.amount} />
              </div>
              <div className="form-group">
                <label>Date paid *</label>
                <input type="date" value={fForm.date} onChange={e => setFForm({ ...fForm, date: e.target.value })} />
                <FieldError message={errors.date} />
              </div>
            </div>
            <div className="form-group">
              <label>Notes</label>
              <textarea rows={2} value={fForm.notes} onChange={e => setFForm({ ...fForm, notes: e.target.value })} placeholder="e.g. Bara rank, weekly" />
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

import { useState } from 'react';
import type { Driver, Vehicle } from '../types';
import { useData } from '../store/DataContext';
import { Modal, FieldError } from './Modal';
import { DriverAccessModal } from './DriverAccessModal';
import { DiscScanner } from './DiscScanner';
import { sameRegistration, type LicenceDisc } from '../utils/licenceDisc';
import {
  COMPLIANCE_FIELDS,
  daysUntil,
  expiryStatus,
  expiryText,
  formatCurrency,
  formatDate,
  isServiceDue,
  kmUntilService,
  num,
} from '../utils';

type Tab = 'vehicles' | 'drivers';

export function Fleet() {
  const [tab, setTab] = useState<Tab>('vehicles');
  const [showArchived, setShowArchived] = useState(false);

  return (
    <>
      <div className="screen-header">
        <h2>Fleet</h2>
        <label className="toggle">
          <input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)} /> Show removed
        </label>
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'vehicles'} className={tab === 'vehicles' ? 'active' : ''} onClick={() => setTab('vehicles')}>🚐 Taxis</button>
        <button role="tab" aria-selected={tab === 'drivers'} className={tab === 'drivers' ? 'active' : ''} onClick={() => setTab('drivers')}>👤 Drivers</button>
      </div>
      {tab === 'vehicles' ? <Vehicles showArchived={showArchived} /> : <Drivers showArchived={showArchived} />}
    </>
  );
}

/* ---------------------------------- Taxis --------------------------------- */

const emptyVehicleForm = {
  registration: '', description: '', route: '', odometerKm: '', lastServiceKm: '',
  licenceDiscExpiry: '', roadworthyExpiry: '', insuranceExpiry: '', operatingPermitExpiry: '',
};
type VehicleForm = typeof emptyVehicleForm;

function Vehicles({ showArchived }: { showArchived: boolean }) {
  const { vehicles, drivers, serviceIntervalKm, add, update, save } = useData();
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null);
  const [form, setForm] = useState<VehicleForm>(emptyVehicleForm);
  const [errors, setErrors] = useState<Partial<Record<keyof VehicleForm, string>>>({});
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState<{ text: string; isError?: boolean } | null>(null);

  const list = vehicles.filter(v => v.isActive !== showArchived);

  const toForm = (v: Vehicle | 'new'): VehicleForm => (v === 'new' ? emptyVehicleForm : {
    registration: v.registration, description: v.description, route: v.route,
    odometerKm: String(v.odometerKm), lastServiceKm: String(v.lastServiceKm),
    licenceDiscExpiry: v.licenceDiscExpiry, roadworthyExpiry: v.roadworthyExpiry,
    insuranceExpiry: v.insuranceExpiry, operatingPermitExpiry: v.operatingPermitExpiry,
  });

  const open = (v: Vehicle | 'new') => {
    setEditing(v);
    setErrors({});
    setScanNote(null);
    setForm(toForm(v));
  };

  /** Fills in the form from a disc. Nothing is saved until the owner taps Save. */
  const handleScan = (disc: LicenceDisc) => {
    setScanning(false);
    // From the list, the disc decides which taxi to open. From an open form, it fills in that form.
    const target = editing ?? vehicles.find(v => sameRegistration(v.registration, disc.registration)) ?? 'new';
    const current = editing ? form : toForm(target);
    if (target !== 'new' && current.registration.trim() && !sameRegistration(current.registration, disc.registration)) {
      setScanNote({ text: `That disc is for ${disc.registration}, not ${current.registration}. Nothing was changed.`, isError: true });
      return;
    }
    const before = current.licenceDiscExpiry;
    setEditing(target);
    setErrors({});
    setForm({
      ...current,
      registration: sameRegistration(current.registration, disc.registration) ? current.registration : disc.registration,
      description: current.description.trim() ? current.description : disc.description,
      licenceDiscExpiry: disc.expiry,
    });
    const notes = [`Disc for ${disc.registration} ${daysUntil(disc.expiry) < 0 ? 'expired' : 'expires'} on ${formatDate(disc.expiry)}.`];
    if (before > disc.expiry) notes.push(`This is earlier than the date you had, ${formatDate(before)}, so check that it is the newest disc.`);
    if (target !== 'new' && !target.isActive) notes.push('This taxi is in your removed list. Restore it there to use it again.');
    notes.push('Check the details, then tap Save.');
    setScanNote({ text: notes.join(' ') });
  };

  const validate = (): boolean => {
    const e: typeof errors = {};
    const reg = form.registration.trim().toUpperCase();
    if (!reg) e.registration = 'Registration is required.';
    else if (vehicles.some(v => (v.registration.toUpperCase() === reg || sameRegistration(v.registration, reg)) && (editing === 'new' || v.id !== editing?.id))) {
      e.registration = 'A taxi with this registration already exists.';
    }
    const odo = num(form.odometerKm);
    const last = num(form.lastServiceKm);
    if (!Number.isFinite(odo) || odo < 0) e.odometerKm = 'Enter the current odometer reading.';
    if (!Number.isFinite(last) || last < 0) e.lastServiceKm = 'Enter the odometer reading at the last service.';
    else if (Number.isFinite(odo) && last > odo) e.lastServiceKm = 'Last service cannot be more than the current odometer.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate() || !editing) return;
    const data = {
      registration: form.registration.trim().toUpperCase(),
      description: form.description.trim(),
      route: form.route.trim(),
      odometerKm: num(form.odometerKm),
      lastServiceKm: num(form.lastServiceKm),
      licenceDiscExpiry: form.licenceDiscExpiry,
      roadworthyExpiry: form.roadworthyExpiry,
      insuranceExpiry: form.insuranceExpiry,
      operatingPermitExpiry: form.operatingPermitExpiry,
    };
    setBusy(true);
    const ok = editing === 'new'
      ? await save(() => add('vehicles', { ...data, isActive: true, createdAt: new Date().toISOString() }), 'Taxi added')
      : await save(() => update('vehicles', editing.id, data), 'Taxi updated');
    setBusy(false);
    if (ok) setEditing(null);
  };

  const markServiced = (v: Vehicle) =>
    save(() => update('vehicles', v.id, { lastServiceKm: v.odometerKm }), `${v.registration} marked as serviced`);

  const setActive = (v: Vehicle, isActive: boolean) => {
    if (!isActive && !confirm(`Remove ${v.registration} from your active fleet? Its history stays in your reports.`)) return;
    save(() => update('vehicles', v.id, { isActive }), isActive ? 'Taxi restored' : 'Taxi removed');
  };

  const set = (k: keyof VehicleForm) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      {!showArchived && (
        <div className="add-row">
          <button className="btn btn-primary add-btn" onClick={() => open('new')}>+ Add Taxi</button>
          <button className="btn btn-secondary add-btn" onClick={() => setScanning(true)}>📷 Scan disc</button>
        </div>
      )}

      {list.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-state-icon">🚐</div>
          <p>{showArchived ? 'No removed taxis.' : 'No taxis yet. Add your first taxi to start tracking it.'}</p>
        </div>
      ) : (
        <div className="item-grid">
          {list.map(v => {
            const due = isServiceDue(v, serviceIntervalKm);
            const kmLeft = kmUntilService(v, serviceIntervalKm);
            const assigned = drivers.filter(d => d.isActive && d.vehicleId === v.id);
            return (
              <div key={v.id} className="card item-card">
                <div className="item-card-head">
                  <div>
                    <div className="item-title">{v.registration}</div>
                    <div className="item-sub">{[v.description, v.route].filter(Boolean).join(' · ') || 'No description'}</div>
                  </div>
                  {due && <span className="badge badge-warning">Service due</span>}
                </div>
                <div className="item-line">Odometer: <strong>{v.odometerKm.toLocaleString()} km</strong></div>
                <div className={`item-line ${due ? 'text-warning' : ''}`}>
                  {due ? `Service overdue by ${(-kmLeft).toLocaleString()} km` : `${kmLeft.toLocaleString()} km until next service`}
                </div>
                <div className="item-line">Drivers: {assigned.length ? assigned.map(d => d.name).join(', ') : <em>none assigned</em>}</div>
                <div className="chips">
                  {COMPLIANCE_FIELDS.map(f => {
                    const date = v[f.key];
                    const status = expiryStatus(date);
                    return (
                      <span key={f.key} className={`chip chip-${status}`} title={date ? `${f.label}: ${formatDate(date)}` : `${f.label}: not captured`}>
                        {f.label}: {date ? (status === 'ok' ? formatDate(date) : expiryText(daysUntil(date))) : '—'}
                      </span>
                    );
                  })}
                </div>
                <div className="item-actions">
                  {v.isActive ? (
                    <>
                      {due && <button className="btn btn-small btn-warning" onClick={() => markServiced(v)}>Mark serviced</button>}
                      <button className="btn btn-small btn-secondary" onClick={() => open(v)}>Edit</button>
                      <button className="btn btn-small btn-ghost" onClick={() => setActive(v, false)}>Remove</button>
                    </>
                  ) : (
                    <button className="btn btn-small btn-secondary" onClick={() => setActive(v, true)}>Restore</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {scanning && <DiscScanner onScan={handleScan} onClose={() => setScanning(false)} />}

      {editing && !scanning && (
        <Modal title={editing === 'new' ? 'Add Taxi' : `Edit ${editing.registration}`} onClose={() => setEditing(null)}>
          <form onSubmit={handleSubmit} noValidate>
            {scanNote && <div className={scanNote.isError ? 'form-error' : 'form-info'} role="status">{scanNote.text}</div>}
            <button type="button" className="btn btn-secondary btn-block add-btn" onClick={() => { setScanNote(null); setScanning(true); }}>📷 Scan licence disc</button>
            <div className="form-group">
              <label>Registration number *</label>
              <input value={form.registration} onChange={set('registration')} placeholder="e.g. GP 123-456" />
              <FieldError message={errors.registration} />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Make / model</label>
                <input value={form.description} onChange={set('description')} placeholder="Toyota Quantum 2019" />
              </div>
              <div className="form-group">
                <label>Route</label>
                <input value={form.route} onChange={set('route')} placeholder="Soweto – Joburg CBD" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Current odometer (km) *</label>
                <input type="number" inputMode="numeric" min="0" value={form.odometerKm} onChange={set('odometerKm')} />
                <FieldError message={errors.odometerKm} />
              </div>
              <div className="form-group">
                <label>Odometer at last service (km) *</label>
                <input type="number" inputMode="numeric" min="0" value={form.lastServiceKm} onChange={set('lastServiceKm')} />
                <FieldError message={errors.lastServiceKm} />
              </div>
            </div>
            <h4 className="form-section">Expiry dates</h4>
            <div className="form-row">
              <div className="form-group"><label>Licence disc</label><input type="date" value={form.licenceDiscExpiry} onChange={set('licenceDiscExpiry')} /></div>
              <div className="form-group"><label>Roadworthy</label><input type="date" value={form.roadworthyExpiry} onChange={set('roadworthyExpiry')} /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Insurance</label><input type="date" value={form.insuranceExpiry} onChange={set('insuranceExpiry')} /></div>
              <div className="form-group"><label>Operating permit</label><input type="date" value={form.operatingPermitExpiry} onChange={set('operatingPermitExpiry')} /></div>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/* --------------------------------- Drivers -------------------------------- */

const emptyDriverForm = { name: '', phone: '', vehicleId: '', dailyTarget: '' };
type DriverForm = typeof emptyDriverForm;

function Drivers({ showArchived }: { showArchived: boolean }) {
  const { drivers, vehicles, entries, members, add, update, save } = useData();
  const [accessFor, setAccessFor] = useState('');
  const accessDriver = drivers.find(d => d.id === accessFor);
  const [editing, setEditing] = useState<Driver | 'new' | null>(null);
  const [form, setForm] = useState<DriverForm>(emptyDriverForm);
  const [errors, setErrors] = useState<Partial<Record<keyof DriverForm, string>>>({});
  const [busy, setBusy] = useState(false);

  const list = drivers.filter(d => d.isActive !== showArchived);
  const activeVehicles = vehicles.filter(v => v.isActive);
  const vehicleReg = (id: string) => vehicles.find(v => v.id === id)?.registration;

  const open = (d: Driver | 'new') => {
    setEditing(d);
    setErrors({});
    setForm(d === 'new' ? emptyDriverForm : { name: d.name, phone: d.phone, vehicleId: d.vehicleId, dailyTarget: d.dailyTarget ? String(d.dailyTarget) : '' });
  };

  const validate = (): boolean => {
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = 'Name is required.';
    if (form.phone && !/^[+\d][\d\s-]{8,}$/.test(form.phone.trim())) e.phone = 'Enter a valid phone number.';
    const target = form.dailyTarget === '' ? 0 : num(form.dailyTarget);
    if (!Number.isFinite(target) || target < 0) e.dailyTarget = 'Target must be zero or more.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate() || !editing) return;
    const data = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      vehicleId: form.vehicleId,
      dailyTarget: form.dailyTarget === '' ? 0 : num(form.dailyTarget),
    };
    setBusy(true);
    const ok = editing === 'new'
      ? await save(() => add('drivers', { ...data, isActive: true, createdAt: new Date().toISOString() }), 'Driver added')
      : await save(() => update('drivers', editing.id, data), 'Driver updated');
    setBusy(false);
    if (ok) setEditing(null);
  };

  const setActive = (d: Driver, isActive: boolean) => {
    if (!isActive && !confirm(`Remove ${d.name}? Their past entries stay in your reports.`)) return;
    save(() => update('drivers', d.id, { isActive }), isActive ? 'Driver restored' : 'Driver removed');
  };

  const set = (k: keyof DriverForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      {!showArchived && <button className="btn btn-primary add-btn" onClick={() => open('new')}>+ Add Driver</button>}

      {list.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-state-icon">👤</div>
          <p>{showArchived ? 'No removed drivers.' : 'No drivers yet. Add a driver and assign them to a taxi.'}</p>
        </div>
      ) : (
        <div className="item-grid">
          {list.map(d => {
            const driverEntries = entries.filter(e => e.driverId === d.id);
            const shortfall = driverEntries.reduce((s, e) => s + Math.max(0, (e.target || 0) - e.cashBrought), 0);
            return (
              <div key={d.id} className="card item-card">
                <div className="item-card-head">
                  <div className="driver-avatar">{d.name.charAt(0).toUpperCase()}</div>
                  <div style={{ flex: 1 }}>
                    <div className="item-title">{d.name}</div>
                    <div className="item-sub">{d.phone ? <a href={`tel:${d.phone.replace(/\s/g, '')}`}>{d.phone}</a> : 'No phone'}</div>
                  </div>
                </div>
                <div className="item-line">Taxi: <strong>{vehicleReg(d.vehicleId) ?? 'Not assigned'}</strong></div>
                <div className="item-line">Daily target: <strong>{d.dailyTarget ? formatCurrency(d.dailyTarget) : 'Not set'}</strong></div>
                <div className="item-line">App login: <strong>{members.some(m => m.driverId === d.id) ? 'Active' : d.inviteCode ? 'Invited' : 'None'}</strong></div>
                <div className={`item-line ${shortfall > 0 ? 'text-error' : ''}`}>All-time shortfall: <strong>{formatCurrency(shortfall)}</strong></div>
                <div className="item-actions">
                  {d.isActive ? (
                    <>
                      <button className="btn btn-small btn-secondary" onClick={() => open(d)}>Edit</button>
                      <button className="btn btn-small btn-secondary" onClick={() => setAccessFor(d.id)}>App access</button>
                      <button className="btn btn-small btn-ghost" onClick={() => setActive(d, false)}>Remove</button>
                    </>
                  ) : (
                    <button className="btn btn-small btn-secondary" onClick={() => setActive(d, true)}>Restore</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {accessDriver && <DriverAccessModal driver={accessDriver} onClose={() => setAccessFor('')} />}

      {editing && (
        <Modal title={editing === 'new' ? 'Add Driver' : `Edit ${editing.name}`} onClose={() => setEditing(null)}>
          <form onSubmit={handleSubmit} noValidate>
            <div className="form-group">
              <label>Full name *</label>
              <input value={form.name} onChange={set('name')} />
              <FieldError message={errors.name} />
            </div>
            <div className="form-group">
              <label>Phone</label>
              <input type="tel" value={form.phone} onChange={set('phone')} placeholder="071 234 5678" />
              <FieldError message={errors.phone} />
            </div>
            <div className="form-group">
              <label>Assigned taxi</label>
              <select value={form.vehicleId} onChange={set('vehicleId')}>
                <option value="">Not assigned</option>
                {activeVehicles.map(v => <option key={v.id} value={v.id}>{v.registration}{v.route ? ` – ${v.route}` : ''}</option>)}
              </select>
              {activeVehicles.length === 0 && <div className="field-hint">Add a taxi first under the Taxis tab.</div>}
            </div>
            <div className="form-group">
              <label>Daily target (R)</label>
              <input type="number" inputMode="decimal" min="0" step="0.01" value={form.dailyTarget} onChange={set('dailyTarget')} placeholder="e.g. 1200" />
              <div className="field-hint">What the driver should bring in each working day. Used to track shortfalls.</div>
              <FieldError message={errors.dailyTarget} />
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

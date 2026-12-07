import { useEffect, useState } from 'react';
import type { DriverAccess, Member, NotifyFn, Submission } from '../types';
import { useAuth } from '../auth/AuthContext';
import { submitAmount, subscribeDriver } from '../store/accessStore';
import { EntryAmounts, EntryForm, type EntryValues } from './EntryForm';
import { Modal, Spinner } from './Modal';
import { errorMessage, formatDate, today } from '../utils';

const STATUS = {
  pending: { label: 'Waiting for confirmation', chip: 'chip-soon' },
  confirmed: { label: 'Confirmed', chip: 'chip-ok' },
  rejected: { label: 'Rejected', chip: 'chip-expired' },
} as const;

/** Everything a driver sees: send in the day's amounts and follow their own entries. */
export function DriverApp({ member, notify }: { member: Member; notify: NotifyFn }) {
  const { signOut } = useAuth();
  const { fleetId, driverId } = member;
  const [access, setAccess] = useState<DriverAccess | null | undefined>(undefined);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Submission | null>(null);
  const [formKey, setFormKey] = useState(0);

  useEffect(
    () => subscribeDriver(fleetId, driverId, { access: setAccess, submissions: setSubmissions }, err => { console.error(err); setError(errorMessage(err)); }),
    [fleetId, driverId],
  );

  const send = async (v: EntryValues, existing: Submission | null) => {
    if (!access) return;
    if (!existing && submissions.some(s => s.date === v.date && s.status !== 'rejected')
      && !confirm(`You already sent an amount for ${formatDate(v.date)}. Send another one?`)) return;
    try {
      const result = await submitAmount(fleetId, existing?.id ?? null, {
        ...v,
        driverId,
        vehicleReg: access.vehicles[v.vehicleId],
        status: 'pending',
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      });
      notify(result === 'queued' ? 'Saved on this phone — it will be sent when you have signal' : 'Sent to the owner');
      setEditing(null);
      if (!existing) setFormKey(k => k + 1);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const renderBody = () => {
    if (access === undefined && !error) return <Spinner />;
    if (!access?.isActive) {
      return (
        <div className="card empty-state">
          <p>{access ? 'Your access has been switched off. Please speak to the owner.' : error || 'Your access is not set up yet. Please speak to the owner.'}</p>
        </div>
      );
    }
    const vehicles = Object.entries(access.vehicles).map(([id, registration]) => ({ id, registration }));
    const formProps = { vehicles, targetFor: () => access.target, hideTarget: access.hideTarget || !access.target, todayOnly: access.todayOnly };
    return (
      <>
        <div className="screen-header"><h2>Hello, {access.driverName}</h2></div>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="two-col">
          <div className="card form-card">
            <h3>{access.todayOnly ? "Send in today's amounts" : 'Send in your amounts'}</h3>
            {vehicles.length === 0 ? (
              <p className="muted">You don't have a taxi assigned yet. Please ask the owner to assign one.</p>
            ) : (
              <EntryForm
                key={`${formKey}-${access.assignedVehicleId}`}
                {...formProps}
                initial={{ vehicleId: access.vehicles[access.assignedVehicleId] ? access.assignedVehicleId : '' }}
                submitLabel="Send to owner"
                onSubmit={v => send(v, null)}
              />
            )}
          </div>
          <div className="card">
            <h3>My entries</h3>
            {submissions.length === 0 ? <p className="muted">Nothing sent yet.</p> : submissions.slice(0, 60).map(s => (
              <div key={s.id} className="entry-item">
                <div className="entry-info">
                  <h4>{formatDate(s.date)} <span className="muted">· {s.vehicleReg}</span></h4>
                  <EntryAmounts e={s} />
                  <div className="chips"><span className={`chip ${STATUS[s.status].chip}`}>{STATUS[s.status].label}</span></div>
                </div>
                {s.status === 'pending' && (!access.todayOnly || s.date === today()) && (
                  <button className="btn btn-small btn-secondary" onClick={() => setEditing(s)}>Edit</button>
                )}
              </div>
            ))}
          </div>
        </div>
        {editing && (
          <Modal title="Edit amounts" onClose={() => setEditing(null)}>
            <EntryForm {...formProps} initial={editing} submitLabel="Save changes" onSubmit={v => send(v, editing)} onCancel={() => setEditing(null)} />
          </Modal>
        )}
      </>
    );
  };

  return (
    <div className="driver-app">
      <header className="app-header">
        <div className="brand">
          <span className="brand-logo">🚕</span>
          <div>
            <div className="brand-name">Taxi Tracker Pro</div>
            {access?.fleetName && <div className="brand-fleet">{access.fleetName}</div>}
          </div>
        </div>
        <button className="btn btn-small btn-secondary" onClick={() => signOut()}>Sign out</button>
      </header>
      <main className="driver-main">{renderBody()}</main>
    </div>
  );
}

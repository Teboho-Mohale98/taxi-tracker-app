import { useState } from 'react';
import type { Driver, Restrictions } from '../types';
import { useData } from '../store/DataContext';
import { buildAccess, createInvite, DEFAULT_RESTRICTIONS, INVITE_DAYS, inviteLink, removeLogins } from '../store/accessStore';
import { Modal } from './Modal';
import { errorMessage } from '../utils';

const OPTIONS: { key: keyof Restrictions; label: string; hint: string }[] = [
  { key: 'todayOnly', label: 'Today only', hint: "Can't enter amounts for past days." },
  { key: 'ownTaxiOnly', label: 'Own taxi only', hint: 'Can only enter amounts for the taxi assigned to them.' },
  { key: 'hideTarget', label: 'Hide target and shortfall', hint: "Can't see their daily target or how much they are short." },
];

/** Owner's controls for one driver's login: restrictions, invite link and removal. */
export function DriverAccessModal({ driver, onClose }: { driver: Driver; onClose: () => void }) {
  const { fleetId, fleet, vehicles, members, accessError, update, save, notify } = useData();
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const logins = members.filter(m => m.driverId === driver.id);
  const joined = logins.length > 0;
  const restrictions = driver.restrictions ?? DEFAULT_RESTRICTIONS;

  const toggle = (key: keyof Restrictions) =>
    save(() => update('drivers', driver.id, { restrictions: { ...restrictions, [key]: !restrictions[key] } }), 'Restrictions updated');

  const invite = async () => {
    setBusy(true);
    try {
      setLink(inviteLink(await createInvite(fleetId, driver, buildAccess(driver, vehicles, fleet?.name ?? ''))));
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const question = joined
      ? `Remove ${driver.name}'s login? They won't be able to send in amounts until you invite them again.`
      : `Cancel ${driver.name}'s invite? The link will stop working.`;
    if (!confirm(question)) return;
    if (await save(() => removeLogins(fleetId, driver, logins), joined ? 'Login removed' : 'Invite cancelled')) setLink('');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      notify('Link copied');
    } catch {
      notify('Press and hold the link to copy it', 'error');
    }
  };

  const message = `Hi ${driver.name}, use this link to send in your daily taxi amounts. It works once and expires in ${INVITE_DAYS} days: ${link}`;
  const phone = driver.phone.replace(/\D/g, '').replace(/^0/, '27');

  return (
    <Modal title={`${driver.name}'s app access`} onClose={onClose}>
      <div className="modal-body">
        {accessError && <div className="form-error" role="alert">Driver logins aren't available: {accessError}</div>}
        <p className="muted">Drivers only see their own entries, never other drivers, costs, profit or reports. Their amounts wait for you to confirm.</p>

        <h4 className="form-section">Restrictions</h4>
        {OPTIONS.map(o => (
          <label key={o.key} className="restriction">
            <input type="checkbox" checked={restrictions[o.key]} onChange={() => toggle(o.key)} />
            <span><strong>{o.label}</strong><span className="field-hint">{o.hint}</span></span>
          </label>
        ))}
        {restrictions.ownTaxiOnly && !driver.vehicleId && (
          <div className="form-error">No taxi is assigned, so this driver can't enter anything yet. Assign one under Edit.</div>
        )}

        <h4 className="form-section">Login</h4>
        {joined
          ? logins.map(m => <div key={m.uid} className="item-line">✅ {m.email}</div>)
          : <div className="muted">{driver.inviteCode ? 'Invited, but not joined yet.' : 'Not invited yet.'}</div>}

        {link && !joined && (
          <div className="invite-box">
            <input readOnly value={link} onFocus={e => e.target.select()} aria-label="Invite link" />
            <div className="item-actions">
              <a className="btn btn-small btn-primary" href={`https://wa.me/${phone}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Send on WhatsApp</a>
              <button type="button" className="btn btn-small btn-secondary" onClick={copy}>Copy link</button>
            </div>
            <div className="field-hint">Works once and expires in {INVITE_DAYS} days. Only send it to {driver.name}.</div>
          </div>
        )}

        <div className="item-actions">
          {!joined && (
            <button type="button" className="btn btn-small btn-primary" disabled={busy || !!accessError} onClick={invite}>
              {busy ? 'Creating…' : driver.inviteCode ? 'Create a new link' : 'Create invite link'}
            </button>
          )}
          {(joined || driver.inviteCode) && <button type="button" className="btn btn-small btn-ghost" onClick={remove}>{joined ? 'Remove login' : 'Cancel invite'}</button>}
        </div>
      </div>
    </Modal>
  );
}

import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useData } from '../store/DataContext';
import { Modal, FieldError } from './Modal';
import { num } from '../utils';

export function Settings({ onClose }: { onClose: () => void }) {
  const { user, signOut } = useAuth();
  const { fleet, serviceIntervalKm, updateFleetSettings, save } = useData();
  const [name, setName] = useState(fleet?.name ?? '');
  const [intervalKm, setIntervalKm] = useState(String(serviceIntervalKm));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e: Record<string, string> = {};
    const km = num(intervalKm);
    if (!name.trim()) e.name = 'Enter your fleet name.';
    if (!Number.isFinite(km) || km < 1000 || km > 100000) e.interval = 'Enter a distance between 1,000 and 100,000 km.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const ok = await save(() => updateFleetSettings({ name: name.trim(), serviceIntervalKm: Math.round(km) }), 'Settings saved');
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal title="Settings" onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label>Fleet / business name</label>
          <input value={name} onChange={e => setName(e.target.value)} />
          <FieldError message={errors.name} />
        </div>
        <div className="form-group">
          <label>Service every (km)</label>
          <input type="number" inputMode="numeric" min="1000" step="500" value={intervalKm} onChange={e => setIntervalKm(e.target.value)} />
          <div className="field-hint">You'll be reminded when a taxi has driven this far since its last service.</div>
          <FieldError message={errors.interval} />
        </div>
        <div className="settings-account">
          <div className="muted small">Signed in as</div>
          <div>{user?.email}</div>
        </div>
        <div className="modal-actions spread">
          <button type="button" className="btn btn-ghost" onClick={() => signOut()}>Sign out</button>
          <div className="modal-actions-right">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

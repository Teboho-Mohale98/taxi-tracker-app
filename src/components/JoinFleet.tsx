import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { useAuth } from '../auth/AuthContext';
import { getInvite, joinFleet, runsOwnFleet, type Invite } from '../store/accessStore';
import { Spinner } from './Modal';
import { errorMessage } from '../utils';

type State = { kind: 'loading' } | { kind: 'ready'; invite: Invite } | { kind: 'problem'; message: string };

async function check(user: User, code: string): Promise<State> {
  try {
    if (await runsOwnFleet(user.uid)) {
      return { kind: 'problem', message: `${user.email} already runs its own fleet, so it can't be used as a driver login. Use the driver's own account.` };
    }
    const invite = await getInvite(code);
    return invite ? { kind: 'ready', invite } : { kind: 'problem', message: 'This invite link has expired or was already used. Ask the owner for a new one.' };
  } catch (err) {
    return { kind: 'problem', message: errorMessage(err) };
  }
}

/** Shown to a signed-in person who opened a driver invite link. */
export function JoinFleet({ user, code, onDismiss }: { user: User; code: string; onDismiss: () => void }) {
  const { signOut } = useAuth();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    check(user, code).then(s => { if (live) setState(s); });
    return () => { live = false; };
  }, [user, code]);

  const join = async (invite: Invite) => {
    setBusy(true);
    setError('');
    try {
      await joinFleet(user, code, invite);
      // The app moves on by itself once the new membership arrives.
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="full-center">
      <div className="card join-card">
        {state.kind === 'loading' && <Spinner label="Checking your invite…" />}
        {state.kind === 'ready' && (
          <>
            <h2>Join {state.invite.fleetName}</h2>
            <p>You'll be able to send in your daily amounts as <strong>{state.invite.driverName}</strong>.</p>
            <p className="muted small">Signed in as {user.email}</p>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="btn btn-primary btn-block" disabled={busy} onClick={() => join(state.invite)}>{busy ? 'Joining…' : 'Join as driver'}</button>
          </>
        )}
        {state.kind === 'problem' && <><h2>Driver invite</h2><p>{state.message}</p></>}
        {state.kind !== 'loading' && !busy && (
          <div className="item-actions">
            <button className="btn btn-small btn-secondary" onClick={() => signOut()}>Use another account</button>
            <button className="btn btn-small btn-ghost" onClick={onDismiss}>Ignore this invite</button>
          </div>
        )}
      </div>
    </div>
  );
}

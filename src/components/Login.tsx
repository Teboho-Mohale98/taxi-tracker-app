import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { errorMessage } from '../utils';
import { pendingInvite } from '../utils/invite';

type Mode = 'signin' | 'signup' | 'reset';

export function Login() {
  const { signIn, signUp, signInWithGoogle, resetPassword } = useAuth();
  const invited = !!pendingInvite();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fleetName, setFleetName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const switchMode = (m: Mode) => { setMode(m); setError(''); setInfo(''); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setInfo('');
    if (mode === 'signup' && password.length < 6) { setError('Password must be at least 6 characters.'); return; }
    setBusy(true);
    try {
      if (mode === 'signin') await signIn(email, password);
      else if (mode === 'signup') await signUp(email, password, invited ? undefined : fleetName);
      else { await resetPassword(email); setInfo('Check your inbox for a link to reset your password.'); }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError(''); setBusy(true);
    try { await signInWithGoogle(); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  const title = mode === 'signin' ? (invited ? 'Sign in to accept your invite' : 'Sign in to your fleet')
    : mode === 'signup' ? (invited ? 'Create your driver login' : 'Create your fleet account') : 'Reset your password';

  return (
    <div className="auth-page">
      <div className="auth-brand">
        <div className="auth-logo">🚕</div>
        <h1>Taxi Tracker Pro</h1>
        <p>Know exactly what every taxi in your fleet makes, spends and owes — every day.</p>
        <ul className="auth-points">
          <li>✔ Daily cash-ins, targets and shortfalls per driver</li>
          <li>✔ Fuel, maintenance, rank and association fees</li>
          <li>✔ Licence disc, roadworthy and insurance reminders</li>
          <li>✔ Works offline at the rank — syncs when you have signal</li>
        </ul>
      </div>

      <div className="auth-card card">
        <h2>{title}</h2>
        {invited && mode === 'signin' && <div className="form-info">You've been invited to send in your daily amounts. Continue with Google, or create an account with your email.</div>}
        <form onSubmit={handleSubmit} noValidate>
          {mode === 'signup' && !invited && (
            <div className="form-group">
              <label htmlFor="fleetName">Fleet or business name</label>
              <input id="fleetName" required value={fleetName} onChange={e => setFleetName(e.target.value)} placeholder="e.g. Mohale Transport" />
            </div>
          )}
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          {mode !== 'reset' && (
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input id="password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required value={password} onChange={e => setPassword(e.target.value)} />
            </div>
          )}

          {error && <div className="form-error" role="alert">{error}</div>}
          {info && <div className="form-info" role="status">{info}</div>}

          <button type="submit" className="btn btn-primary btn-block" disabled={busy || !email || (mode !== 'reset' && !password) || (mode === 'signup' && !invited && !fleetName.trim())}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
          </button>
        </form>

        {mode !== 'reset' && (
          <>
            <div className="auth-divider"><span>or</span></div>
            <button type="button" className="btn btn-secondary btn-block" onClick={handleGoogle} disabled={busy}>Continue with Google</button>
          </>
        )}

        <div className="auth-links">
          {mode === 'signin' && (
            <>
              <button type="button" className="link-btn" onClick={() => switchMode('reset')}>Forgot password?</button>
              <span>New here? <button type="button" className="link-btn" onClick={() => switchMode('signup')}>Create an account</button></span>
            </>
          )}
          {mode !== 'signin' && (
            <span>Already have an account? <button type="button" className="link-btn" onClick={() => switchMode('signin')}>Sign in</button></span>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import type { Member, NotifyFn, Screen } from '../types';
import { useAuth, ensureFleet } from '../auth/AuthContext';
import { DataProvider, useData } from '../store/DataContext';
import { subscribeMember } from '../store/accessStore';
import { clearInvite, pendingInvite } from '../utils/invite';
import { useNotification } from '../utils/useNotification';
import { Dashboard } from './Dashboard';
import { Fleet } from './Fleet';
import { DailyEntries } from './DailyEntries';
import { Costs } from './Costs';
import { Reports } from './Reports';
import { Notification } from './Notification';
import { BottomNav } from './BottomNav';
import { Login } from './Login';
import { DriverApp } from './DriverApp';
import { JoinFleet } from './JoinFleet';
import { Settings } from './Settings';
import { Spinner } from './Modal';

export function App() {
  const { user, loading } = useAuth();
  const { notification, showNotification } = useNotification();

  if (loading) return <div className="full-center"><Spinner /></div>;
  if (!user) return <Login />;

  return (
    <>
      <SignedIn key={user.uid} user={user} notify={showNotification} />
      {notification && <Notification message={notification.message} type={notification.type} />}
    </>
  );
}

/** Sends the account to the right place: a driver's screen, an invite, or the owner's app. */
function SignedIn({ user, notify }: { user: User; notify: NotifyFn }) {
  const { signOut } = useAuth();
  const [member, setMember] = useState<Member | null | 'loading' | 'removed'>('loading');
  const [invite, setInvite] = useState(pendingInvite);

  useEffect(() => subscribeMember(
    user.uid,
    // A login that is removed while in use must not turn into an owner account.
    m => setMember(prev => m ?? (prev === 'loading' || prev === null ? null : 'removed')),
    err => { console.error(err); setMember(prev => (prev === 'loading' ? null : prev)); },
  ), [user.uid]);

  const joined = member !== null && typeof member === 'object' && member.inviteCode === invite;
  useEffect(() => { if (joined) clearInvite(); }, [joined]);

  if (member === 'loading') return <div className="full-center"><Spinner /></div>;
  if (member === 'removed') {
    return (
      <div className="full-center">
        <div className="card join-card">
          <h2>Your login was removed</h2>
          <p>Please ask the owner for a new invite link.</p>
          <button className="btn btn-primary" onClick={() => signOut()}>Sign out</button>
        </div>
      </div>
    );
  }
  if (invite && !joined) return <JoinFleet user={user} code={invite} onDismiss={() => { clearInvite(); setInvite(''); }} />;
  if (member) return <DriverApp member={member} notify={notify} />;
  return <DataProvider fleetId={user.uid} notify={notify}><Shell /></DataProvider>;
}

function Shell() {
  const { user } = useAuth();
  const { fleet, loading, error } = useData();
  const [screen, setScreen] = useState<Screen>('dashboard');
  const [showSettings, setShowSettings] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  // Safety net: if the fleet document was never created (e.g. sign-up was
  // interrupted), create it now.
  useEffect(() => {
    if (!loading && !fleet && user) ensureFleet(user).catch(err => console.error(err));
  }, [loading, fleet, user]);

  useEffect(() => { document.querySelector('.main-content')?.scrollTo(0, 0); }, [screen]);

  const renderScreen = () => {
    switch (screen) {
      case 'dashboard': return <Dashboard onNavigate={setScreen} />;
      case 'fleet': return <Fleet />;
      case 'daily-entries': return <DailyEntries />;
      case 'costs': return <Costs />;
      case 'reports': return <Reports />;
    }
  };

  return (
    <div className="app-container">
      <header className="app-header no-print">
        <div className="brand">
          <span className="brand-logo">🚕</span>
          <div>
            <div className="brand-name">Taxi Tracker Pro</div>
            {fleet?.name && <div className="brand-fleet">{fleet.name}</div>}
          </div>
        </div>
        <button className="header-btn" onClick={() => setShowSettings(true)} aria-label="Settings">⚙️</button>
      </header>
      {!online && <div className="offline-bar no-print">You're offline — you can keep working. Changes will sync when you reconnect.</div>}
      <BottomNav activeScreen={screen} onScreenChange={setScreen} />
      <main className="main-content">
        {error ? (
          <div className="card error-card" role="alert">
            <h3>We couldn't load your fleet</h3>
            <p>{error}</p>
            <button className="btn btn-primary" onClick={() => window.location.reload()}>Try again</button>
          </div>
        ) : loading ? <Spinner label="Loading your fleet…" /> : renderScreen()}
      </main>
      {showSettings && <Settings onClose={() => setShowSettings(false)} />}
    </div>
  );
}

import { useEffect, useState } from 'react';
import type { Screen } from '../types';
import { useAuth, ensureFleet } from '../auth/AuthContext';
import { DataProvider, useData } from '../store/DataContext';
import { useNotification } from '../utils/useNotification';
import { Dashboard } from './Dashboard';
import { Fleet } from './Fleet';
import { DailyEntries } from './DailyEntries';
import { Costs } from './Costs';
import { Reports } from './Reports';
import { Notification } from './Notification';
import { BottomNav } from './BottomNav';
import { Login } from './Login';
import { Settings } from './Settings';
import { Spinner } from './Modal';

export function App() {
  const { user, loading } = useAuth();
  const { notification, showNotification } = useNotification();

  if (loading) return <div className="full-center"><Spinner /></div>;
  if (!user) return <Login />;

  return (
    <DataProvider key={user.uid} fleetId={user.uid} notify={showNotification}>
      <Shell />
      {notification && <Notification message={notification.message} type={notification.type} />}
    </DataProvider>
  );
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

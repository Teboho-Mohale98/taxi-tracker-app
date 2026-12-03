import type { Screen } from '../types';

interface BottomNavProps {
  activeScreen: Screen;
  onScreenChange: (screen: Screen) => void;
}

const navItems: { screen: Screen; icon: string; label: string }[] = [
  { screen: 'dashboard', icon: '📊', label: 'Dashboard' },
  { screen: 'fleet', icon: '🚐', label: 'Fleet' },
  { screen: 'daily-entries', icon: '💵', label: 'Cash-In' },
  { screen: 'costs', icon: '🔧', label: 'Costs' },
  { screen: 'reports', icon: '📈', label: 'Reports' },
];

/** Bottom tab bar on phones, left sidebar on wider screens (see CSS). */
export function BottomNav({ activeScreen, onScreenChange }: BottomNavProps) {
  return (
    <nav className="bottom-nav no-print" aria-label="Main">
      {navItems.map(item => (
        <button
          key={item.screen}
          className={`nav-item ${activeScreen === item.screen ? 'active' : ''}`}
          aria-current={activeScreen === item.screen ? 'page' : undefined}
          onClick={() => onScreenChange(item.screen)}
        >
          <span className="nav-icon" aria-hidden="true">{item.icon}</span>
          <span className="nav-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

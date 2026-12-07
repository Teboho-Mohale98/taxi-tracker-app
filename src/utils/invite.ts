const KEY = 'taxi-tracker-invite';

// The code travels after the # so it is never sent to the web server. It is kept
// for this tab, so it survives signing in or resetting a password.
const match = /^#invite=([0-9a-f]{40})$/.exec(window.location.hash);
if (match) {
  sessionStorage.setItem(KEY, match[1]);
  history.replaceState(null, '', window.location.pathname);
}

// Opening a link in a tab that already shows the app only changes the hash.
window.addEventListener('hashchange', () => {
  if (window.location.hash.startsWith('#invite=')) window.location.reload();
});

export function pendingInvite(): string {
  return sessionStorage.getItem(KEY) ?? '';
}

export function clearInvite(): void {
  sessionStorage.removeItem(KEY);
}

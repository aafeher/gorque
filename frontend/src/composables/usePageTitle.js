// The browser tab's title (7.3): "<page> · gorque", so the tab, the history and a screen
// reader say where you are. Pages name themselves in the router (meta.title); the dashboard
// names the route on show.
const APP = import.meta.env.VITE_APP_TITLE || 'gorque';

export function setPageTitle(page) {
  document.title = page ? `${page} · ${APP}` : APP;
}

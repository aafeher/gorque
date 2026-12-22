import { ApiError } from './client.js';

// A failed request in words for the page: { kind, message, detail }. kind: 'offline' (no
// answer at all), 'expired', 'denied', 'missing', 'busy', 'server' or 'other'; detail is
// the server's own text, for the curious and for bug reports. null for a request the page
// itself called off.
export function describeError(error) {
  if (error?.name === 'AbortError') return null;
  if (!(error instanceof ApiError)) {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return {
      kind: 'offline',
      message: offline
        ? "You're offline. Connect to the internet, then try again."
        : "Can't reach the server. Check your connection, then try again.",
      detail: '',
    };
  }
  const detail = error.data && typeof error.data === 'object' ? error.data.error || '' : '';
  const say = (kind, message) => ({ kind, message, detail });
  if (error.status === 401) return say('expired', 'Your session has expired. Sign in again.');
  if (error.status === 403) return say('denied', "Your account can't open this.");
  if (error.status === 404) return say('missing', "It isn't there any more.");
  if (error.status === 429) return say('busy', 'Too many requests. Wait a moment, then try again.');
  if (error.status >= 500) {
    return say('server', 'The server ran into a problem. Try again in a moment.');
  }
  return { kind: 'other', message: detail || `The server answered ${error.status}.`, detail: '' };
}

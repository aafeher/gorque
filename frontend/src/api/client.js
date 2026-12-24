// The one place that talks to the gorque backend: base URL, token, JSON and errors.

const baseURL = import.meta.env.VITE_API_URL || '/api';

// Where Torque Pro uploads to (the settings page shows it): VITE_UPLOAD_URL when it is set,
// else /upload next to the API (GET /upload sits beside /api on the backend), on this
// site when the API is a path.
export function uploadUrl() {
  const own = import.meta.env.VITE_UPLOAD_URL;
  if (own) return own;
  const root = baseURL.replace(/\/api\/?$/, '');
  return new URL(`${root}/upload`, window.location.origin).href;
}

// An address only this computer reaches (localhost and the like): no use to Torque Pro on
// a phone.
export function isLocalAddress(url) {
  try {
    const host = new URL(url).hostname;
    return (
      ['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(host) || host.endsWith('.localhost')
    );
  } catch {
    return false;
  }
}

const TOKEN_KEY = 'token';

// Requests sent before the page asks for them (13.2b, sendEarly): url -> { at, promise }.
// The first request() for the same address, soon enough, gets that answer; once. A refreshed
// token is the same account's; signing out drops them (authToken.clear()).
const early = new Map();
const EARLY_FOR_MS = 30000;

// "Keep me signed in" keeps the token in localStorage; without it the token lives in
// sessionStorage and is gone when the browser closes. set() without `persist` keeps the
// token where it already is (as on a token refresh), and in localStorage by default.
export const authToken = {
  get: () => localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY),
  set: (token, { persist } = {}) => {
    const keep = persist ?? sessionStorage.getItem(TOKEN_KEY) === null;
    (keep ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    (keep ? sessionStorage : localStorage).removeItem(TOKEN_KEY);
  },
  clear: () => {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    early.clear(); // signed out: the answers sent early were for that account
  },
};

// Called when the server turns down the token of a signed-in request (401): the app signs
// out and says why. Not for a token replaced meanwhile (refreshed or signed out).
let onExpired = null;
export function onSessionExpired(handler) {
  onExpired = handler;
}

// What the server says when it turns the token down (middlewares/jwt.go, and the refresh
// and user lookups in handlers/). Other 401s answer the request itself, such as a wrong
// current password, and leave the session alone. A 401 without a message (from a proxy,
// say) counts as the token's.
const TOKEN_REFUSALS = [
  'missing authorization header',
  'wrong authorization method',
  'invalid token',
  'missing user_id claim',
  'user id not found in context',
];
export function refusesToken(status, data) {
  if (status !== 401) return false;
  const message = data && typeof data === 'object' ? String(data.error || '') : '';
  return !message || TOKEN_REFUSALS.includes(message.toLowerCase());
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

function buildURL(path, query) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null) params.append(key, value);
  }
  const qs = params.toString();
  return `${baseURL}${path}${qs ? `?${qs}` : ''}`;
}

async function readBody(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

// The answer of a request sent early to this address, if one is waiting; then no more.
function takeEarly(url) {
  const hit = early.get(url);
  if (!hit) return null;
  early.delete(url);
  return Date.now() - hit.at < EARLY_FOR_MS ? hit.promise : null;
}

// That answer for an asker that can call it off: it rejects as fetch would, with the
// signal's reason (an AbortError), and the answer is left alone.
function abortable(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.finally(() => signal.removeEventListener('abort', onAbort)).then(resolve, reject);
  });
}

// A GET the page is about to make, sent now (signed in only).
export function sendEarly(path, query) {
  const token = authToken.get();
  if (!token) return;
  const url = buildURL(path, query);
  const promise = send(url, { method: 'GET', token });
  // A failure is the asker's, when it asks: not an unhandled one meanwhile.
  promise.catch(() => {});
  early.set(url, { at: Date.now(), promise });
}

// Resolves with the parsed response body. Rejects with ApiError when the server
// answers with a non-2xx status (message: the server's `error` field when it sends one),
// and with the fetch error itself when the request cannot be made at all.
export async function request(path, { method = 'GET', query, body, auth = true, signal } = {}) {
  const url = buildURL(path, query);
  if (method === 'GET' && auth) {
    const sent = takeEarly(url);
    if (sent) return abortable(sent, signal);
  }
  return send(url, { method, body, token: auth ? authToken.get() : null, signal });
}

async function send(url, { method, body, token, signal }) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  const data = await readBody(response);

  if (!response.ok) {
    if (refusesToken(response.status, data) && token && token === authToken.get()) onExpired?.();
    const serverMessage = data && typeof data === 'object' ? data.error : null;
    throw new ApiError(serverMessage || `HTTP error: ${response.status}`, response.status, data);
  }
  return data;
}

export const api = {
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  register: (email, password) =>
    request('/auth/register', { method: 'POST', body: { email, password }, auth: false }),
  refreshToken: () => request('/refresh', { method: 'POST' }),

  getProfile: () => request('/profile'),
  updateProfileName: (name) => request('/profile/name', { method: 'PUT', body: { name } }),
  updateProfilePassword: (currentPassword, newPassword) =>
    request('/profile/password', { method: 'PUT', body: { currentPassword, newPassword } }),

  getConfiguration: () => request('/configuration'),
  getDevices: () => request('/device'),
  getSessions: (deviceId) => request('/session', { query: { 'device-id': deviceId } }),
  // Distance, duration, speeds and a speed profile of every route of a vehicle (8.1).
  getSessionStats: (deviceId) => request('/session/stats', { query: { 'device-id': deviceId } }),
  // The route's records; optionally only some fields ([keys]) and a stretch [from, to) of it
  // (epoch ms), to load it a piece at a time (R14).
  getSessionData: (deviceId, sessionId, { fields, from, to, signal } = {}) =>
    request('/data', {
      query: {
        'device-id': deviceId,
        'session-id': sessionId,
        ...(fields && { fields: fields.join(',') }),
        ...(from !== undefined && { from }),
        ...(to !== undefined && { to }),
      },
      signal,
    }),
  // How many readings each field of a route has, and the window they are read from.
  getSessionFields: (deviceId, sessionId, { signal } = {}) =>
    request('/data/fields', {
      query: { 'device-id': deviceId, 'session-id': sessionId },
      signal,
    }),
};

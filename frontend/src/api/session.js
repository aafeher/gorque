// The signed-in session: when its token runs out, and where to go after signing in again.

// How long before the end the app offers to stay signed in.
export const WARN_BEFORE_MS = 5 * 60 * 1000;

// Input (pointer, keys, wheel) this recent counts as using the app: then the session is
// extended quietly before it ends; otherwise the app warns first.
export const ACTIVE_WITHIN_MS = 15 * 60 * 1000;

// Whether the last input (epoch ms; 0 for none yet) was recent enough.
export function isActive(lastInput, now = Date.now()) {
  return lastInput > 0 && now - lastInput <= ACTIVE_WITHIN_MS;
}

// The token's expiry (epoch ms) from its payload; null without one or for no JWT at all.
export function tokenExpiry(token) {
  const part = typeof token === 'string' ? token.split('.')[1] : null;
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const exp = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))).exp;
    return Number.isFinite(exp) ? exp * 1000 : null;
  } catch {
    return null;
  }
}

// When to warn and when to sign out, in ms from `now` (0: at once). null without an expiry.
export function sessionTimers(expiry, now = Date.now()) {
  if (!Number.isFinite(expiry)) return null;
  // setTimeout takes at most a 32-bit number of ms (about 24.8 days).
  const clamp = (ms) => Math.min(2 ** 31 - 1, Math.max(0, ms));
  return { warnIn: clamp(expiry - WARN_BEFORE_MS - now), endIn: clamp(expiry - now) };
}

// A page of this app to go back to after signing in (?redirect=…); null for anything else.
export function safeRedirect(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return null;
  if (value.includes('\\') || /^\/(login|register)(?:[/?#]|$)/.test(value)) return null;
  return value;
}

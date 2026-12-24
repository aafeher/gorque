import { ApiError } from '@/api/client';

// Checks and messages shared by the sign-in and sign-up forms. The rules match the
// backend (handlers/validation.go), so most mistakes are caught before a request.
// Messages are message keys (auth.error.*): the form turns them into words where it shows
// them (authText), so one already on screen follows a language switch.
const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

export function checkEmail(email) {
  if (!email.trim()) return 'auth.error.emailRequired';
  if (!EMAIL_PATTERN.test(email.trim())) return 'auth.error.emailInvalid';
  return '';
}

// newPassword: the sign-up rules; signing in only needs a password at all.
export function checkPassword(password, { newPassword = false } = {}) {
  if (!password) return newPassword ? 'auth.error.passwordChoose' : 'auth.error.passwordRequired';
  if (newPassword && password.length < PASSWORD_MIN) return 'auth.error.passwordShort';
  if (newPassword && password.length > PASSWORD_MAX) return 'auth.error.passwordLong';
  return '';
}

// The backend's own validation messages, in the wording the form uses.
const SERVER_MESSAGES = [
  ['email is required', 'email', 'auth.error.emailRequired'],
  ['invalid email format', 'email', 'auth.error.emailInvalid'],
  ['password is required', 'password', 'auth.error.passwordChoose'],
  ['at least', 'password', 'auth.error.passwordShort'],
  ['too long', 'password', 'auth.error.passwordLong'],
];

// Turns a failed request into { field: 'email' | 'password' | null, message }.
// field null means the message belongs to the whole form. message is a key, or the
// server's own words when they are none we know.
export function describeAuthError(error) {
  if (!(error instanceof ApiError)) {
    return { field: null, message: 'auth.error.offline' };
  }
  if (error.status === 429) {
    return { field: null, message: 'auth.error.tooMany' };
  }
  // Sign in: the backend says "user not found" or "wrong password"; say neither, so the
  // form does not reveal which emails have an account.
  if (error.status === 401) return { field: null, message: 'auth.error.wrong' };
  if (error.status >= 500) {
    return { field: null, message: 'auth.error.server' };
  }
  const text = (error.message || '').toLowerCase();
  // Sign up with a taken email: the backend passes on the database error.
  if (text.includes('unique') && text.includes('email')) {
    return { field: 'email', message: 'auth.error.taken' };
  }
  const known = SERVER_MESSAGES.find(([needle]) => text.includes(needle));
  if (known) return { field: known[1], message: known[2] };
  return { field: null, message: error.message };
}

// A message in words: a key in the language on show, with the password limits filled in;
// anything else (the server's own words) as it is. t and te: from useI18n().
export function authText(t, te, message) {
  if (!message) return '';
  return te(message) ? t(message, { min: PASSWORD_MIN, max: PASSWORD_MAX }) : message;
}

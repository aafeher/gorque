import { ApiError } from '@/api/client';

// Checks and messages shared by the sign-in and sign-up forms. The rules match the
// backend (handlers/validation.go), so most mistakes are caught before a request.
const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

export function checkEmail(email) {
  if (!email.trim()) return 'Enter your email address.';
  if (!EMAIL_PATTERN.test(email.trim()))
    return 'Enter a valid email address, like name@example.com.';
  return '';
}

// newPassword: the sign-up rules; signing in only needs a password at all.
export function checkPassword(password, { newPassword = false } = {}) {
  if (!password) return newPassword ? 'Choose a password.' : 'Enter your password.';
  if (newPassword && password.length < PASSWORD_MIN) {
    return `Use at least ${PASSWORD_MIN} characters.`;
  }
  if (newPassword && password.length > PASSWORD_MAX) {
    return `Use at most ${PASSWORD_MAX} characters.`;
  }
  return '';
}

// The backend's own validation messages, in the wording the form uses.
const SERVER_MESSAGES = [
  ['email is required', 'email', 'Enter your email address.'],
  ['invalid email format', 'email', 'Enter a valid email address, like name@example.com.'],
  ['password is required', 'password', 'Choose a password.'],
  ['at least', 'password', `Use at least ${PASSWORD_MIN} characters.`],
  ['too long', 'password', `Use at most ${PASSWORD_MAX} characters.`],
];

// Turns a failed request into { field: 'email' | 'password' | null, message }.
// field null means the message belongs to the whole form.
export function describeAuthError(error) {
  if (!(error instanceof ApiError)) {
    return { field: null, message: "Can't reach the server. Check your connection and try again." };
  }
  if (error.status === 429) {
    return { field: null, message: 'Too many attempts. Wait a few minutes, then try again.' };
  }
  // Sign in: the backend says "user not found" or "wrong password"; say neither, so the
  // form does not reveal which emails have an account.
  if (error.status === 401) return { field: null, message: 'Email or password is incorrect.' };
  if (error.status >= 500) {
    return { field: null, message: 'Something went wrong on the server. Try again in a moment.' };
  }
  const text = (error.message || '').toLowerCase();
  // Sign up with a taken email: the backend passes on the database error.
  if (text.includes('unique') && text.includes('email')) {
    return { field: 'email', message: 'An account with this email already exists.' };
  }
  const known = SERVER_MESSAGES.find(([needle]) => text.includes(needle));
  if (known) return { field: known[1], message: known[2] };
  return { field: null, message: error.message };
}

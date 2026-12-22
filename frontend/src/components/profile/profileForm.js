import { ApiError } from '@/api/client';
import { describeError } from '@/api/errors';
import { PASSWORD_MIN } from '@/components/auth/authForm';

// Checks and messages of the profile's forms (7.4). The rules match the backend
// (handlers/validation.go and UpdateProfilePassword), so most mistakes are caught before a
// request; the backend counts bytes, so an accented name runs out sooner.
const NAME_MAX_BYTES = 100;
const PASSWORD_MAX = 128;

// The name as it will be saved: trimmed. Empty is fine: the account then goes by its email.
export function checkName(name) {
  const trimmed = name.trim();
  if (!trimmed) return '';
  if ([...trimmed].length < 2) return 'Use at least 2 characters, or leave it empty.';
  if (new TextEncoder().encode(trimmed).length > NAME_MAX_BYTES) {
    return 'Use a shorter name (at most 100 characters).';
  }
  return '';
}

// { current, next, confirm }: a message for each field, '' where it is fine. The
// confirmation is only checked once the new password itself is.
export function checkPasswordChange({ current, next, confirm }) {
  const errors = { current: '', next: '', confirm: '' };
  if (!current) errors.current = 'Enter your current password.';
  if (!next) errors.next = 'Choose a new password.';
  else if (next.length < PASSWORD_MIN) errors.next = `Use at least ${PASSWORD_MIN} characters.`;
  else if (next.length > PASSWORD_MAX) errors.next = `Use at most ${PASSWORD_MAX} characters.`;
  else if (next === current) errors.next = 'Choose a password different from the current one.';
  if (!errors.next) {
    if (!confirm) errors.confirm = 'Type the new password again.';
    else if (confirm !== next) errors.confirm = "The passwords don't match.";
  }
  return errors;
}

// The backend's own messages, in the wording of the forms: [needle, field, message].
const SERVER_MESSAGES = [
  ['must be different', 'next', 'Choose a password different from the current one.'],
  ['new password is required', 'next', 'Choose a new password.'],
  ['new password must be at least', 'next', `Use at least ${PASSWORD_MIN} characters.`],
  ['new password too long', 'next', `Use at most ${PASSWORD_MAX} characters.`],
  ['name must be at least', 'name', 'Use at least 2 characters, or leave it empty.'],
  ['name too long', 'name', 'Use a shorter name (at most 100 characters).'],
];

// A failed save as { field: 'name' | 'current' | 'next' | null, message }; field null means
// the message belongs to the whole form.
export function describeProfileError(error) {
  if (error instanceof ApiError) {
    const text = String(error.data?.error || '').toLowerCase();
    // A wrong current password: the request's own 401, the session stays (client.js).
    if (error.status === 401 && text.includes('current password')) {
      return { field: 'current', message: 'The current password is incorrect.' };
    }
    if (error.status === 400) {
      const known = SERVER_MESSAGES.find(([needle]) => text.includes(needle));
      if (known) return { field: known[1], message: known[2] };
    }
  }
  return { field: null, message: describeError(error)?.message || 'Something went wrong.' };
}

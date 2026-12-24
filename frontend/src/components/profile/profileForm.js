import { ApiError } from '@/api/client';
import { describeError } from '@/api/errors';
import { PASSWORD_MIN } from '@/components/auth/authForm';
import { t } from '@/i18n';

// Checks and messages of the profile's forms (7.4). The rules match the backend
// (handlers/validation.go and UpdateProfilePassword), so most mistakes are caught before a
// request; the backend counts bytes, so an accented name runs out sooner.
const NAME_MAX_BYTES = 100;
const PASSWORD_MAX = 128;

// Messages are message keys, or { key, params } (i18n say): the page puts them into words
// where it shows them, so one on screen follows a language switch.
const SHORT = { key: 'profile.error.nextShort', params: { min: PASSWORD_MIN } };
const LONG = { key: 'profile.error.nextLong', params: { max: PASSWORD_MAX } };

// The name as it will be saved: trimmed. Empty is fine: the account then goes by its email.
export function checkName(name) {
  const trimmed = name.trim();
  if (!trimmed) return '';
  if ([...trimmed].length < 2) return 'profile.error.nameShort';
  if (new TextEncoder().encode(trimmed).length > NAME_MAX_BYTES) return 'profile.error.nameLong';
  return '';
}

// { current, next, confirm }: a message for each field, '' where it is fine. The
// confirmation is only checked once the new password itself is.
export function checkPasswordChange({ current, next, confirm }) {
  const errors = { current: '', next: '', confirm: '' };
  if (!current) errors.current = 'profile.error.currentRequired';
  if (!next) errors.next = 'profile.error.nextRequired';
  else if (next.length < PASSWORD_MIN) errors.next = SHORT;
  else if (next.length > PASSWORD_MAX) errors.next = LONG;
  else if (next === current) errors.next = 'profile.error.nextSame';
  if (!errors.next) {
    if (!confirm) errors.confirm = 'profile.error.confirmRequired';
    else if (confirm !== next) errors.confirm = 'profile.error.confirmMismatch';
  }
  return errors;
}

// The backend's own messages, in the wording of the forms: [needle, field, message].
const SERVER_MESSAGES = [
  ['must be different', 'next', 'profile.error.nextSame'],
  ['new password is required', 'next', 'profile.error.nextRequired'],
  ['new password must be at least', 'next', SHORT],
  ['new password too long', 'next', LONG],
  ['name must be at least', 'name', 'profile.error.nameShort'],
  ['name too long', 'name', 'profile.error.nameLong'],
];

// A failed save as { field: 'name' | 'current' | 'next' | null, message }; field null means
// the message belongs to the whole form.
export function describeProfileError(error) {
  if (error instanceof ApiError) {
    const text = String(error.data?.error || '').toLowerCase();
    // A wrong current password: the request's own 401, the session stays (client.js).
    if (error.status === 401 && text.includes('current password')) {
      return { field: 'current', message: 'profile.error.currentWrong' };
    }
    if (error.status === 400) {
      const known = SERVER_MESSAGES.find(([needle]) => text.includes(needle));
      if (known) return { field: known[1], message: known[2] };
    }
  }
  // The request's own failure, in the words of the moment.
  return {
    field: null,
    message: () => describeError(error)?.message || t('profile.error.other'),
  };
}

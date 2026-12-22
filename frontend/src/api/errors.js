import { ApiError } from './client.js';
import { t } from '../i18n/index.js';

// A failed request in words for the page: { kind, message, detail }. kind: 'offline' (no
// answer at all), 'expired', 'denied', 'missing', 'busy', 'server' or 'other'; detail is
// the server's own text, for the curious and for bug reports. null for a request the page
// itself called off. The words are in the language on show: call it where they are shown
// (a computed, the template), and keep the error, not the words.
export function describeError(error) {
  if (error?.name === 'AbortError') return null;
  if (!(error instanceof ApiError)) {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return {
      kind: 'offline',
      message: t(offline ? 'error.offline' : 'error.unreachable'),
      detail: '',
    };
  }
  const detail = error.data && typeof error.data === 'object' ? error.data.error || '' : '';
  const say = (kind) => ({ kind, message: t(`error.${kind}`), detail });
  if (error.status === 401) return say('expired');
  if (error.status === 403) return say('denied');
  if (error.status === 404) return say('missing');
  if (error.status === 429) return say('busy');
  if (error.status >= 500) return say('server');
  return {
    kind: 'other',
    message: detail || t('error.status', { status: error.status }),
    detail: '',
  };
}

// The message with the server's own words after it, when it gave any.
export function errorText(error) {
  const text = describeError(error);
  if (!text) return '';
  return text.detail
    ? t('error.withDetail', { message: text.message, detail: text.detail })
    : text.message;
}

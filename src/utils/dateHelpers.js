import { addDays, endOfMonth, format, getDaysInMonth, isValid, parseISO, startOfMonth } from 'date-fns';

/** Dates travel through the app as 'YYYY-MM-DD' strings, matching Postgres DATE. */
export const toISODate = (d) => format(d, 'yyyy-MM-dd');
export const parseDate = (s) => (s instanceof Date ? s : parseISO(s));
export const isValidISODate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && isValid(parseISO(s));

/** Today's date in the company time zone (default India Standard Time). */
export function todayISO(timeZone = 'Asia/Kolkata') {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export const shiftDate = (iso, days) => toISODate(addDays(parseISO(iso), days));

export function monthBounds(year, month) {
  const first = new Date(year, month - 1, 1);
  return { start: toISODate(startOfMonth(first)), end: toISODate(endOfMonth(first)), days: getDaysInMonth(first) };
}

/** All 'YYYY-MM-DD' dates in a month. */
export function datesInMonth(year, month) {
  const { days } = monthBounds(year, month);
  return Array.from({ length: days }, (_, i) => `${year}-${String(month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`);
}

/** Inclusive day count between two ISO dates. */
export function daysBetween(startISO, endISO) {
  const ms = Date.UTC(...isoParts(endISO)) - Date.UTC(...isoParts(startISO));
  return Math.round(ms / 86400000) + 1;
}
function isoParts(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return [y, m - 1, d];
}

export const maxISO = (a, b) => (a > b ? a : b);
export const minISO = (a, b) => (a < b ? a : b);

export const formatDate = (iso, pattern = 'dd MMM yyyy') => (iso ? format(parseISO(iso), pattern) : '—');
export const formatDateTime = (ts) => (ts ? format(new Date(ts), 'dd MMM yyyy, h:mm a') : '—');
export const weekdayOf = (iso) => parseISO(iso).getDay(); // 0 = Sunday

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthLabel = (year, month) => `${MONTHS[month - 1]} ${year}`;

import { supabase } from './supabase.js';

/** Turn Supabase/Postgres errors into messages an HR manager can act on. */
export function friendlyError(error) {
  if (!error) return 'Something went wrong.';
  const msg = error.message || String(error);
  if (error.code === '23505' && /employee_code/.test(msg)) return 'That employee ID is already in use.';
  if (error.code === '23505' && /holiday_date/.test(msg)) return 'A holiday already exists on that date.';
  if (error.code === '23505') return 'This record already exists.';
  if (error.code === '23503') return 'This record is linked to attendance or payroll and cannot be deleted. Mark the employee inactive instead.';
  if (error.code === '23514') return 'Some values are not allowed. Please check the form.';
  if (error.code === '42501' || /row-level security|Not authorised|permission denied/i.test(msg)) return 'You do not have permission to do that.';
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Cannot reach the server. Check your internet connection and try again.';
  if (/JWT expired|invalid JWT/i.test(msg)) return 'Your session has expired. Please sign in again.';
  return msg;
}

/** Unwrap a Supabase response: return data or throw a friendly Error. */
export function unwrap({ data, error }) {
  if (error) {
    const e = new Error(friendlyError(error));
    e.cause = error;
    throw e;
  }
  return data;
}

/**
 * Fetch every row of a query, 1000 at a time (Supabase caps a single
 * response at 1000 rows by default; a month of attendance for 70 people
 * is ~2,170 rows).
 * @param {(from:number,to:number)=>any} build  returns a query with .range applied
 */
export async function fetchAll(build, pageSize = 1000) {
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const page = unwrap(await build().range(from, from + pageSize - 1));
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

export const db = () => supabase;

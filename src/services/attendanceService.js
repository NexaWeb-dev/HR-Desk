import { supabase } from '../lib/supabase.js';
import { fetchAll, unwrap } from '../lib/api.js';

const COLUMNS = 'id, employee_id, attendance_date, status, remarks, leave_pay_status, leave_type, created_by, updated_by, created_at, updated_at';

/**
 * Mark the company's weekly off days (Sunday by default) as Weekly Off for
 * everyone who has nothing marked on them yet, up to today. Days HR already
 * marked are never changed. A failure (for example the migration not applied
 * yet) only logs a warning so attendance still loads.
 */
async function applyWeeklyOffs(startISO, endISO) {
  const { error } = await supabase.rpc('apply_weekly_offs', { p_from: startISO, p_to: endISO });
  if (error) console.warn('Automatic weekly offs were not applied:', error.message);
}

export const attendanceService = {
  applyWeeklyOffs,

  async forDate(dateISO) {
    await applyWeeklyOffs(dateISO, dateISO);
    return fetchAll(() => supabase.from('attendance').select(COLUMNS).eq('attendance_date', dateISO).order('employee_id'));
  },

  async forRange(startISO, endISO, employeeId = null) {
    await applyWeeklyOffs(startISO, endISO);
    return fetchAll(() => {
      let q = supabase.from('attendance').select(COLUMNS)
        .gte('attendance_date', startISO).lte('attendance_date', endISO);
      if (employeeId) q = q.eq('employee_id', employeeId);
      return q.order('attendance_date').order('employee_id');
    });
  },

  /**
   * Save many statuses for one date in a single transaction. Existing rows
   * are updated (unique employee + date), never duplicated.
   * @param {{employee_id:string,status:string,remarks?:string}[]} entries
   */
  async save(dateISO, entries) {
    return unwrap(await supabase.rpc('save_attendance', { p_date: dateISO, p_entries: entries }));
  },

  /** Decide how LEAVE days are paid: 'paid' | 'unpaid' | 'pending'. */
  async setLeavePay(attendanceIds, status) {
    return unwrap(await supabase.rpc('set_leave_pay_status', { p_attendance_ids: attendanceIds, p_status: status }));
  }
};

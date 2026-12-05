import { supabase } from '../lib/supabase.js';
import { fetchAll, unwrap } from '../lib/api.js';

export const settingsService = {
  async get() {
    return unwrap(await supabase.from('company_settings').select('*').eq('id', 1).single());
  },
  async update(patch) {
    return unwrap(await supabase.from('company_settings').update(patch).eq('id', 1).select('*').single());
  }
};

export const holidayService = {
  async list() {
    return fetchAll(() => supabase.from('holidays').select('*').order('holiday_date'));
  },
  async between(startISO, endISO) {
    return fetchAll(() => supabase.from('holidays').select('*').gte('holiday_date', startISO).lte('holiday_date', endISO).order('holiday_date'));
  },
  async add(holiday_date, name) {
    return unwrap(await supabase.from('holidays').insert({ holiday_date, name: name.trim() }).select('*').single());
  },
  async remove(id) {
    unwrap(await supabase.from('holidays').delete().eq('id', id));
  }
};

export const auditService = {
  async recent({ limit = 100, entity = null } = {}) {
    let q = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(limit);
    if (entity) q = q.eq('entity', entity);
    return unwrap(await q);
  }
};

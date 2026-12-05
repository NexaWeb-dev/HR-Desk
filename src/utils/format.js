const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** ₹1,23,456.78 */
export const formatINR = (v) => (v === null || v === undefined || v === '' ? '—' : inr.format(Number(v)));
/** ₹1,23,457 (for dashboards) */
export const formatINRCompact = (v) => (v === null || v === undefined ? '—' : inrWhole.format(Number(v)));
export const formatNumber = (v) => (v === null || v === undefined ? '—' : num.format(Number(v)));
export const formatPercent = (v) => (v === null || v === undefined || Number.isNaN(v) ? '—' : `${num.format(v)}%`);

export const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');

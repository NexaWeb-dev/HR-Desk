import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { STATUS_BY_VALUE } from '../../lib/constants.js';

const SERIES = ['present', 'half_day', 'leave', 'absent'];

/** Stacked daily counts for the month so far. */
export function AttendanceTrend({ data }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke="#f1f5f9" />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} interval="preserveStartEnd" />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
        <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12, boxShadow: '0 8px 24px rgba(15,23,42,.08)' }}
          labelFormatter={(l, p) => p?.[0]?.payload?.label || l} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
        {SERIES.map((k, i) => (
          <Bar key={k} dataKey={k} name={STATUS_BY_VALUE[k].label} stackId="a" fill={STATUS_BY_VALUE[k].chart} radius={i === SERIES.length - 1 ? [3, 3, 0, 0] : 0} maxBarSize={22} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

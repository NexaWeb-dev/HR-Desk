import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { STATUS_BY_VALUE } from '../../lib/constants.js';

const SERIES = ['present', 'half_day', 'leave', 'absent'];
const AXIS = { fontSize: 11, fill: '#66756D' };

/** Stacked daily counts for the month so far. The card footer acts as the legend. */
export function AttendanceTrend({ data }) {
  return (
    <ResponsiveContainer width="100%" height={248}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }} barCategoryGap="28%">
        <CartesianGrid vertical={false} stroke="#EDF2E8" />
        <XAxis dataKey="day" tickLine={false} axisLine={{ stroke: '#E4EBDD' }} tick={AXIS} interval="preserveStartEnd" tickMargin={6} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS} width={44} />
        <Tooltip cursor={{ fill: 'rgba(7,102,83,.05)' }}
          contentStyle={{ borderRadius: 6, border: '1px solid #E4EBDD', fontSize: 12, padding: '8px 10px', boxShadow: '0 6px 16px rgba(12,52,44,.08)' }}
          labelStyle={{ color: '#17352D', fontWeight: 600, marginBottom: 4 }}
          itemStyle={{ padding: 0 }}
          labelFormatter={(l, p) => p?.[0]?.payload?.label || l} />
        {SERIES.map((k, i) => (
          <Bar key={k} dataKey={k} name={STATUS_BY_VALUE[k].label} stackId="a" fill={STATUS_BY_VALUE[k].chart}
            radius={i === SERIES.length - 1 ? [2, 2, 0, 0] : 0} maxBarSize={16} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

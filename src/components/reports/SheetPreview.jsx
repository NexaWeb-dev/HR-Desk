import { memo, useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Sheet } from 'lucide-react';
import { formatINR } from '../../utils/format.js';
import { Badge, Button, cx } from '../common/ui.jsx';
import { Modal } from '../common/Modal.jsx';

/*
 * Spreadsheet-style preview of the exact sheets that will be written to the
 * .xlsx file. It reads the same SheetJS cell objects (value, style, number
 * format, merges, column widths, frozen panes), so what you see is what you
 * download.
 */

const ROW_HEADER = 44;
const COL_HEADER = 24;
const DEFAULT_ROW = 26;

const colName = (c) => {
  let s = '';
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
const decodeCol = (letters) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const decodeCell = (a1) => {
  const m = /^([A-Z]+)(\d+)$/.exec(a1);
  return { c: decodeCol(m[1]), r: Number(m[2]) - 1 };
};
const decodeRange = (ref) => {
  const [s, e = s] = ref.split(':');
  return { s: decodeCell(s), e: decodeCell(e) };
};

/** Show a cell the way Excel would, using its number format. */
function display(cell) {
  if (!cell || cell.v === '' || cell.v === null || cell.v === undefined) return '';
  if (cell.t !== 'n') return String(cell.v);
  const z = cell.z || '';
  if (z.includes('₹')) return formatINR(cell.v);
  if (z.includes('%')) return `${Number(cell.v).toFixed(1)}%`;
  return Number(cell.v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function cellStyle(cell) {
  const s = cell?.s || {};
  const style = {};
  if (s.fill?.fgColor?.rgb) style.background = `#${s.fill.fgColor.rgb.slice(-6)}`;
  if (s.font?.bold) style.fontWeight = 600;
  if (s.font?.color?.rgb) style.color = `#${s.font.color.rgb.slice(-6)}`;
  if (s.font?.sz) style.fontSize = `${Math.round(s.font.sz * 1.2)}px`;
  const h = s.alignment?.horizontal || (cell?.t === 'n' ? 'right' : 'left');
  style.textAlign = h;
  return style;
}

const SheetGrid = memo(function SheetGrid({ sheet }) {
  const { ws, freeze } = sheet;
  const layout = useMemo(() => {
    const range = decodeRange(ws['!ref'] || 'A1');
    const rows = range.e.r + 1;
    const cols = range.e.c + 1;
    const widths = Array.from({ length: cols }, (_, c) => Math.round(((ws['!cols']?.[c]?.wch) || 10) * 7.2 + 12));
    const heights = Array.from({ length: rows }, (_, r) => {
      const hpt = ws['!rows']?.[r]?.hpt;
      return hpt ? Math.max(DEFAULT_ROW, Math.round(hpt * 1.33)) : DEFAULT_ROW;
    });
    // merged areas: the top-left cell spans, the rest are skipped
    const span = new Map();
    const covered = new Set();
    for (const m of ws['!merges'] || []) {
      span.set(`${m.s.r}:${m.s.c}`, { rowSpan: m.e.r - m.s.r + 1, colSpan: m.e.c - m.s.c + 1 });
      for (let r = m.s.r; r <= m.e.r; r += 1) for (let c = m.s.c; c <= m.e.c; c += 1) if (r !== m.s.r || c !== m.s.c) covered.add(`${r}:${c}`);
    }
    const fr = freeze?.rows || 0;
    const fc = freeze?.cols || 0;
    const top = [COL_HEADER];
    for (let r = 0; r < fr; r += 1) top.push(top[r] + heights[r]);
    const left = [ROW_HEADER];
    for (let c = 0; c < fc; c += 1) left.push(left[c] + widths[c]);
    return { rows, cols, widths, heights, span, covered, fr, fc, top, left };
  }, [ws, freeze]);

  const { rows, cols, widths, heights, span, covered, fr, fc, top, left } = layout;
  const totalWidth = ROW_HEADER + widths.reduce((a, b) => a + b, 0);

  return (
    <div className="scroll-thin relative h-full overflow-auto bg-white">
      <table className="border-separate border-spacing-0 text-[12px] text-slate-800" style={{ width: totalWidth, tableLayout: 'fixed' }}>
        <colgroup>
          <col style={{ width: ROW_HEADER }} />
          {widths.map((w, c) => <col key={c} style={{ width: w }} />)}
        </colgroup>
        <thead>
          <tr style={{ height: COL_HEADER }}>
            <th className="sticky left-0 top-0 z-40 border-b border-r border-slate-300 bg-slate-100" />
            {widths.map((_, c) => (
              <th key={c} className={cx('sticky top-0 z-30 border-b border-r border-slate-300 bg-slate-100 text-[11px] font-medium text-slate-500', c < fc && 'z-40')}
                style={c < fc ? { left: left[c] } : undefined}>{colName(c)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, r) => {
            const frozenRow = r < fr;
            return (
              <tr key={r} style={{ height: heights[r] }}>
                <th className={cx('sticky left-0 border-b border-r border-slate-300 bg-slate-100 text-[11px] font-medium text-slate-500', frozenRow ? 'z-30' : 'z-20')}
                  style={frozenRow ? { top: top[r] } : undefined}>{r + 1}</th>
                {Array.from({ length: cols }, (_, c) => {
                  const key = `${r}:${c}`;
                  if (covered.has(key)) return null;
                  const cell = ws[`${colName(c)}${r + 1}`];
                  const sp = span.get(key);
                  const frozenCol = c < fc && !sp;
                  const sticky = frozenRow || frozenCol;
                  const style = { ...cellStyle(cell) };
                  if (frozenRow) style.top = top[r];
                  if (frozenCol) style.left = left[c];
                  if (sticky && !style.background) style.background = '#fff';
                  const text = display(cell);
                  const wrap = cell?.s?.alignment?.wrapText;
                  return (
                    <td key={c} rowSpan={sp?.rowSpan} colSpan={sp?.colSpan} title={text.length > 18 ? text : undefined}
                      className={cx('border-b border-r border-slate-200 px-1.5 tabular-nums',
                        wrap ? 'whitespace-normal leading-tight' : 'overflow-hidden text-ellipsis whitespace-nowrap',
                        sticky && 'sticky', frozenRow && frozenCol ? 'z-20' : frozenRow ? 'z-10' : frozenCol ? 'z-10' : '',
                        frozenRow && r === fr - 1 && 'border-b-2 border-b-slate-400',
                        frozenCol && c === fc - 1 && 'border-r-2 border-r-slate-400')}
                      style={style}>
                      {text}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
});

/**
 * @param {{ name:string, ws:object, freeze?:{rows:number,cols:number} }[]} sheets
 */
export function SheetPreview({ open, onClose, title, sheets = [], filename, final, onDownload, downloading }) {
  const [active, setActive] = useState(0);
  useEffect(() => { if (open) setActive(0); }, [open, sheets]);
  const sheet = sheets[active];
  const rowCount = sheet ? decodeRange(sheet.ws['!ref'] || 'A1').e.r + 1 : 0;

  return (
    <Modal open={open} onClose={onClose} size="full" bodyClassName="flex min-h-0 flex-1 flex-col p-0"
      title={title}
      description={<span className="inline-flex flex-wrap items-center gap-2">
        <FileSpreadsheet className="size-4 text-emerald-600" />{filename}
        {final === true && <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-600/20">Final</Badge>}
        {final === false && <Badge className="bg-amber-50 text-amber-700 ring-amber-600/20">Preview, not final</Badge>}
      </span>}
      footer={<>
        <p className="mr-auto self-center text-xs text-slate-500">This is exactly what the Excel file will contain. Frozen rows and columns stay in place when you scroll, as in Excel.</p>
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button icon={Download} onClick={onDownload} loading={downloading} data-autofocus>Download .xlsx</Button>
      </>}>
      {sheet && (
        <>
          <div className="min-h-0 flex-1">
            <SheetGrid sheet={sheet} />
          </div>
          <div className="flex items-center gap-1 border-t border-slate-200 bg-slate-50 px-2 py-1.5" role="tablist" aria-label="Sheets">
            {sheets.map((s, i) => (
              <button key={s.name} type="button" role="tab" aria-selected={i === active} onClick={() => setActive(i)}
                className={cx('inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium',
                  i === active ? 'bg-white text-emerald-700 shadow-sm ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white/70')}>
                <Sheet className="size-3.5" />{s.name}
              </button>
            ))}
            <span className="ml-auto pr-2 text-[11px] text-slate-500">{rowCount} rows</span>
          </div>
        </>
      )}
    </Modal>
  );
}

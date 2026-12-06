import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CalendarCheck2, CheckCheck, ChevronLeft, ChevronRight, CircleDot, Keyboard, Lock, PartyPopper, Save, Sun, Undo2, UserPlus } from 'lucide-react';
import { employeeService } from '../services/employeeService.js';
import { attendanceService } from '../services/attendanceService.js';
import { payrollService } from '../services/payrollService.js';
import { holidayService } from '../services/settingsService.js';
import { useSettings } from '../contexts/SettingsContext.jsx';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges.js';
import { ATTENDANCE_STATUSES, AUTO_WEEKLY_OFF_REMARK, STATUS_BY_VALUE, WEEKDAYS } from '../lib/constants.js';
import { formatDate, isValidISODate, shiftDate, todayISO, weekdayOf } from '../utils/dateHelpers.js';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, IconButton, LoadingBlock, PageHeader, cx } from '../components/common/ui.jsx';
import { Input, SearchInput, Select } from '../components/common/form.jsx';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { StatusButtons } from '../components/attendance/StatusButtons.jsx';
import { LeavePayPill } from '../components/common/StatusPill.jsx';

export default function Attendance() {
  const { settings, enabledStatuses } = useSettings();
  const today = todayISO(settings.timezone);
  const [params, setParams] = useSearchParams();
  const requested = params.get('date');
  const date = isValidISODate(requested) && requested <= today ? requested : today;

  const [state, setState] = useState({ loading: true, error: null, employees: [], saved: new Map(), holiday: null, finalized: new Set() });
  const [draft, setDraft] = useState(new Map());
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDate, setPendingDate] = useState(null);
  const [bulk, setBulk] = useState(null); // { status, label }
  const [showKeys, setShowKeys] = useState(false);
  const tableRef = useRef(null);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const [y, m] = date.split('-').map(Number);
      const [employees, rows, holidays, payroll] = await Promise.all([
        employeeService.employedOn(date),
        attendanceService.forDate(date),
        holidayService.between(date, date),
        payrollService.forMonth(y, m)
      ]);
      setState({
        loading: false, error: null, employees,
        saved: new Map(rows.map((r) => [r.employee_id, r])),
        holiday: holidays[0] || null,
        finalized: new Set(payroll.filter((p) => p.status === 'finalized').map((p) => p.employee_id))
      });
      setDraft(new Map());
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: e.message }));
    }
  }, [date]);

  useEffect(() => { load(); }, [load]);

  // ---- derived values ----------------------------------------------------
  const valueOf = useCallback((empId) => {
    const d = draft.get(empId);
    const s = state.saved.get(empId);
    return { status: d?.status ?? s?.status ?? null, remarks: d?.remarks ?? s?.remarks ?? '' };
  }, [draft, state.saved]);

  const dirtyIds = useMemo(() => {
    const ids = [];
    for (const [id, d] of draft) {
      const s = state.saved.get(id);
      const status = d.status ?? s?.status ?? null;
      const remarks = (d.remarks ?? s?.remarks ?? '').trim();
      if (status && (status !== (s?.status ?? null) || remarks !== (s?.remarks ?? '').trim())) ids.push(id);
    }
    return ids;
  }, [draft, state.saved]);
  const dirty = dirtyIds.length > 0;
  const dirtySet = useMemo(() => new Set(dirtyIds), [dirtyIds]);

  const departments = useMemo(() => [...new Set(state.employees.map((e) => e.department))].sort(), [state.employees]);

  const counts = useMemo(() => {
    const c = Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s.value, 0]));
    c.unmarked = 0;
    for (const e of state.employees) {
      const st = valueOf(e.id).status;
      if (st) c[st] += 1; else c.unmarked += 1;
    }
    return c;
  }, [state.employees, valueOf]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.employees.filter((e) => {
      if (dept && e.department !== dept) return false;
      if (q && !e.full_name.toLowerCase().includes(q) && !e.employee_code.toLowerCase().includes(q)) return false;
      const st = valueOf(e.id).status;
      if (statusFilter === 'unmarked') return !st;
      if (statusFilter === 'changed') return dirtySet.has(e.id);
      if (statusFilter) return st === statusFilter;
      return true;
    });
  }, [state.employees, search, dept, statusFilter, valueOf, dirtySet]);

  const weekday = weekdayOf(date);
  const isWeeklyOff = (settings.weekly_off_days || []).includes(weekday);

  // ---- editing -----------------------------------------------------------
  const setStatus = useCallback((empId, status) => {
    setDraft((prev) => {
      const next = new Map(prev);
      next.set(empId, { ...(next.get(empId) || {}), status });
      return next;
    });
  }, []);
  const setRemarks = useCallback((empId, remarks) => {
    setDraft((prev) => {
      const next = new Map(prev);
      next.set(empId, { ...(next.get(empId) || {}), remarks });
      return next;
    });
  }, []);

  /** Apply one status to the visible rows; by default only to rows without a decision. */
  const applyBulk = (status, overwrite) => {
    setDraft((prev) => {
      const next = new Map(prev);
      for (const e of visible) {
        if (!overwrite && valueOf(e.id).status) continue;
        next.set(e.id, { ...(next.get(e.id) || {}), status });
      }
      return next;
    });
    setBulk(null);
  };
  const startBulk = (status) => {
    const target = visible.filter((e) => !valueOf(e.id).status).length;
    const decided = visible.length - target;
    if (decided === 0) { applyBulk(status, false); return; }
    setBulk({ status, target, decided });
  };

  const save = async () => {
    if (!dirty) return;
    setSaving(true);
    const entries = dirtyIds.map((id) => {
      const v = valueOf(id);
      let remarks = v.remarks.trim() || null;
      // An automatic weekly off changed by HR (e.g. to Present) drops the "Auto" note
      if (remarks === AUTO_WEEKLY_OFF_REMARK && v.status !== 'weekly_off') remarks = null;
      return { employee_id: id, status: v.status, remarks };
    });
    try {
      await attendanceService.save(date, entries);
      toast.success(`Attendance saved for ${entries.length} ${entries.length === 1 ? 'employee' : 'employees'}`, { description: formatDate(date, 'EEEE, d MMMM yyyy') });
      await load();
    } catch (e) {
      toast.error('Attendance was not saved', { description: e.message });
    } finally {
      setSaving(false);
    }
  };

  const goTo = (next) => {
    if (next > today) return;
    if (dirty) { setPendingDate(next); return; }
    setParams(next === today ? {} : { date: next });
  };

  const blocker = useUnsavedChanges(dirty);

  // Ctrl/Cmd + S saves
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (dirty && !saving) save(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Keyboard marking: focus a row, press P/A/L/H/W/O, move with ↑/↓
  const keyMap = useMemo(() => Object.fromEntries(enabledStatuses.map((s) => [s.key, s.value])), [enabledStatuses]);
  const onRowKey = (e, empId, index) => {
    if (e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    const focusRow = (i) => tableRef.current?.querySelector(`[data-row="${i}"]`)?.focus();
    if (keyMap[k]) { e.preventDefault(); setStatus(empId, keyMap[k]); focusRow(index + 1); }
    else if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); focusRow(index + 1); }
    else if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); focusRow(index - 1); }
  };

  // ---- render ------------------------------------------------------------
  const [y, m] = date.split('-').map(Number);
  const monthName = formatDate(date, 'MMMM yyyy');

  return (
    <div className="pb-24">
      <PageHeader
        title="Daily Attendance"
        description="Mark everyone for the day, then save. Nothing is assumed: unmarked employees stay highlighted."
        actions={<>
          <Link to={`/attendance/history?year=${y}&month=${m}`}><Button variant="secondary" icon={CalendarCheck2}>Month view</Button></Link>
          <Button icon={Save} onClick={save} disabled={!dirty} loading={saving}>Save attendance</Button>
        </>}
      />

      {/* Date bar */}
      <Card className="mb-4 flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label="Previous day" onClick={() => goTo(shiftDate(date, -1))} />
          <Input type="date" aria-label="Attendance date" value={date} max={today} className="w-40" onChange={(e) => e.target.value && goTo(e.target.value)} />
          <IconButton icon={ChevronRight} label="Next day" onClick={() => goTo(shiftDate(date, 1))} disabled={date >= today} />
          {date !== today && <Button variant="ghost" size="sm" onClick={() => goTo(today)}>Today</Button>}
        </div>
        <div className="min-w-0">
          <p className="text-base font-semibold text-slate-900">{formatDate(date, 'EEEE, d MMMM yyyy')}</p>
          <div className="mt-0.5 flex flex-wrap gap-1.5">
            {date === today && <Badge className="bg-brand-50 text-brand-700 ring-brand-600/20">Today</Badge>}
            {isWeeklyOff && <Badge className="bg-slate-100 text-slate-600 ring-slate-500/20">{WEEKDAYS[weekday]} is a weekly off · marked automatically</Badge>}
            {state.holiday && <Badge className="bg-violet-50 text-violet-700 ring-violet-600/20">Holiday: {state.holiday.name}</Badge>}
          </div>
        </div>
        <div className="ml-auto flex flex-wrap gap-1.5 text-xs">
          <Chip label="Employees" value={state.employees.length} />
          {ATTENDANCE_STATUSES.map((s) => <Chip key={s.value} label={s.label} value={counts[s.value]} dot={s.dot} onClick={() => setStatusFilter(statusFilter === s.value ? '' : s.value)} active={statusFilter === s.value} />)}
          <Chip label="Not marked" value={counts.unmarked} warn={counts.unmarked > 0} onClick={() => setStatusFilter(statusFilter === 'unmarked' ? '' : 'unmarked')} active={statusFilter === 'unmarked'} />
        </div>
      </Card>

      {state.finalized.size > 0 && (
        <Alert tone="info" icon={Lock} className="mb-4" title={`Payroll for ${monthName} is finalized for ${state.finalized.size} ${state.finalized.size === 1 ? 'employee' : 'employees'}`}>
          You can still correct attendance, but finalized salaries won't change unless that payroll is reopened.
        </Alert>
      )}

      {(isWeeklyOff || state.holiday) && counts.unmarked > 0 && !state.loading && (
        <Alert tone="info" icon={state.holiday ? PartyPopper : Sun} className="mb-4"
          title={state.holiday ? `${state.holiday.name} is a company holiday` : `${WEEKDAYS[weekday]} is a weekly off`}
          action={<Button size="sm" variant="secondary" onClick={() => startBulk(state.holiday ? 'holiday' : 'weekly_off')}>
            Mark unmarked as {state.holiday ? 'Holiday' : 'Weekly Off'}
          </Button>}>
          Employees who are working today can still be marked Present individually.
        </Alert>
      )}

      {isWeeklyOff && !state.holiday && counts.unmarked === 0 && !state.loading && state.employees.length > 0 && (
        <Alert tone="info" icon={Sun} className="mb-4" title={`${WEEKDAYS[weekday]} is a weekly off: everyone was marked Weekly Off automatically`}>
          Weekly off is a paid day, so no salary is cut. If someone worked today, change them to Present and save.
        </Alert>
      )}

      <Card>
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
          <SearchInput value={search} onChange={setSearch} placeholder="Search name or ID" className="w-full sm:w-60" />
          <Select aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)} className="w-auto">
            <option value="">All departments</option>
            {departments.map((d) => <option key={d}>{d}</option>)}
          </Select>
          <Select aria-label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto">
            <option value="">All statuses</option>
            <option value="unmarked">Not marked</option>
            <option value="changed">Unsaved changes</option>
            {ATTENDANCE_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
          <div className="ml-auto flex items-center gap-2">
            <IconButton icon={Keyboard} label="Keyboard shortcuts" onClick={() => setShowKeys((v) => !v)} className={showKeys ? 'bg-slate-100 text-slate-800' : ''} />
            <Button variant="secondary" icon={CheckCheck} onClick={() => startBulk('present')} disabled={!visible.length}>Mark all present</Button>
          </div>
        </div>
        {showKeys && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-600">
            <span className="font-medium text-slate-700">Click a row, then press:</span>
            {enabledStatuses.map((s) => <span key={s.value}><kbd className="rounded border border-slate-300 bg-white px-1.5 font-mono">{s.key.toUpperCase()}</kbd> {s.label}</span>)}
            <span><kbd className="rounded border border-slate-300 bg-white px-1.5 font-mono">↑ ↓</kbd> Move</span>
            <span><kbd className="rounded border border-slate-300 bg-white px-1.5 font-mono">Ctrl S</kbd> Save</span>
          </div>
        )}

        {state.loading ? <LoadingBlock label="Loading attendance…" />
          : state.error ? <ErrorState message={state.error} onRetry={load} />
          : state.employees.length === 0 ? (
            <EmptyState icon={UserPlus} title="No employees on this date" description="Only employees who had joined (and not left) by this date appear here."
              action={<Link to="/employees"><Button icon={UserPlus}>Add employees</Button></Link>} />
          ) : visible.length === 0 ? (
            <EmptyState title="No employees match these filters" action={<Button variant="secondary" onClick={() => { setSearch(''); setDept(''); setStatusFilter(''); }}>Clear filters</Button>} />
          ) : (
            <div className="scroll-thin overflow-x-auto">
              <table ref={tableRef} className="w-full text-sm md:min-w-[760px]">
                <thead className="max-md:hidden">
                  <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500">
                    <th className="w-24 py-2.5 pl-4 pr-2 font-medium">ID</th>
                    <th className="py-2.5 pr-3 font-medium">Employee</th>
                    <th className="py-2.5 pr-3 font-medium">Status</th>
                    <th className="w-[26%] py-2.5 pr-4 font-medium">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((e, i) => {
                    const v = valueOf(e.id);
                    const saved = state.saved.get(e.id);
                    const changed = dirtySet.has(e.id);
                    const statuses = enabledStatuses.some((s) => s.value === v.status) || !v.status ? enabledStatuses : [...enabledStatuses, STATUS_BY_VALUE[v.status]];
                    return (
                      <tr key={e.id} data-row={i} tabIndex={0} onKeyDown={(ev) => onRowKey(ev, e.id, i)}
                        className={cx('group border-b border-slate-100 outline-none transition-colors last:border-0 focus:bg-brand-50/60 max-md:flex max-md:flex-col max-md:gap-2 max-md:px-4 max-md:py-3',
                          !v.status && 'bg-amber-50/50', changed && 'bg-blue-50/40')}>
                        <td className={cx('py-2 pl-4 pr-2 align-middle font-mono text-xs text-slate-500 max-md:hidden', !v.status && 'border-l-2 border-amber-400')}>{e.employee_code}</td>
                        <td className="py-2 pr-3 align-middle max-md:p-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-900">{e.full_name}</span>
                            <span className="font-mono text-[11px] text-slate-400 md:hidden">{e.employee_code}</span>
                            {changed && <CircleDot className="size-3 text-brand-500" aria-label="Unsaved change" />}
                            {state.finalized.has(e.id) && <Lock className="size-3 text-slate-400" aria-label="Payroll finalized" />}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span>{e.department}</span>
                            {!v.status && <span className="font-medium text-amber-700">· Not marked</span>}
                            {e.employment_end_date && <span>· Last day {formatDate(e.employment_end_date, 'd MMM')}</span>}
                          </div>
                        </td>
                        <td className="py-2 pr-3 align-middle max-md:p-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusButtons value={v.status} statuses={statuses} name={e.full_name} onChange={(st) => setStatus(e.id, st)} />
                            {saved?.status === 'leave' && v.status === 'leave' && <LeavePayPill value={saved.leave_pay_status} />}
                          </div>
                        </td>
                        <td className="py-2 pr-4 align-middle max-md:p-0">
                          <Input value={v.remarks} maxLength={500} placeholder="Optional" aria-label={`Remarks for ${e.full_name}`}
                            onChange={(ev) => setRemarks(e.id, ev.target.value)} className="h-8 text-xs" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
      </Card>

      {/* Sticky save bar */}
      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 shadow-[0_-8px_24px_rgba(15,23,42,.08)] backdrop-blur animate-fade-in">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <span className="grid size-8 place-items-center rounded-full bg-brand-50 text-brand-600"><CircleDot className="size-4" /></span>
            <p className="text-sm text-slate-700"><b>{dirtyIds.length}</b> unsaved {dirtyIds.length === 1 ? 'change' : 'changes'} for {formatDate(date, 'd MMM yyyy')}
              {counts.unmarked > 0 && <span className="text-amber-700"> · {counts.unmarked} still not marked</span>}</p>
            <div className="ml-auto flex gap-2">
              <Button variant="secondary" icon={Undo2} onClick={() => setDraft(new Map())} disabled={saving}>Discard</Button>
              <Button icon={Save} onClick={save} loading={saving}>Save attendance</Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog open={Boolean(bulk)} onClose={() => setBulk(null)} title={`Mark as ${bulk ? STATUS_BY_VALUE[bulk.status].label : ''}`}
        confirmLabel={`Only the ${bulk?.target ?? 0} not marked`} onConfirm={() => applyBulk(bulk.status, false)}
        message={bulk && <>
          <p>{bulk.decided} of the {bulk.target + bulk.decided} employees shown already have a status.</p>
          <p className="mt-2">Apply <b>{STATUS_BY_VALUE[bulk.status].label}</b> only to the {bulk.target} not marked, or overwrite everyone?</p>
          <Button variant="ghost" size="sm" className="mt-3 text-rose-600" onClick={() => applyBulk(bulk.status, true)}>Overwrite all {bulk.target + bulk.decided}</Button>
        </>} />

      <ConfirmDialog open={Boolean(pendingDate)} onClose={() => setPendingDate(null)} tone="danger" title="Discard unsaved changes?"
        message={`You have ${dirtyIds.length} unsaved ${dirtyIds.length === 1 ? 'change' : 'changes'} for ${formatDate(date, 'd MMM')}. They will be lost.`}
        confirmLabel="Discard and continue"
        onConfirm={() => { const next = pendingDate; setPendingDate(null); setDraft(new Map()); setParams(next === today ? {} : { date: next }); }} />

      <ConfirmDialog open={blocker.state === 'blocked'} onClose={() => blocker.reset?.()} tone="danger" title="Leave without saving?"
        message={`You have ${dirtyIds.length} unsaved attendance ${dirtyIds.length === 1 ? 'change' : 'changes'}. They will be lost.`}
        confirmLabel="Leave page" onConfirm={() => blocker.proceed?.()} />
    </div>
  );
}

function Chip({ label, value, dot, warn, onClick, active }) {
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick}
      className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-1 ring-1 ring-inset transition-colors',
        active ? 'bg-slate-900 text-white ring-slate-900' : warn ? 'bg-amber-50 text-amber-800 ring-amber-600/20 hover:bg-amber-100' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}>
      {dot && <span className={cx('size-1.5 rounded-full', dot)} aria-hidden />}
      {label} <b className="tabular-nums">{value}</b>
    </Tag>
  );
}

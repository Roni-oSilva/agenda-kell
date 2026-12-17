'use client';
import { useEffect, useState } from 'react';
import { api, Btn, Card, Field, inputCls, METHOD_LABEL, Msg, STATUS_LABEL, useApi } from '@/lib/client';
import { addDays, brl, dateOfInstant, fmtTimeBR, hmToMin, todayBR, weekdayOf } from '@/lib/time';
import { shiftMonth } from '@/components/Calendar';

type B = { id: string; public_code: string; service_name: string; start_at: string; end_at: string; status: string; total_cents: number; paid_cents: number; deposit_cents: number; notes: string | null; customers: { id: string; name: string; phone_e164: string }; payments?: { id: string; status: string; kind: string; amount_cents: number; method: string; provider: string }[] };
const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WORK = WD.slice(1); // sem domingo
// Cores por situação: usadas no resumo, no mês e na linha do tempo.
const PAL: Record<string, { c: string; bg: string; short: string }> = {
  confirmado: { c: '#1f9d63', bg: '#e2f6ec', short: 'Confirmado' },
  aguardando_pagamento: { c: '#d49a00', bg: '#fff3d1', short: 'Aguard. pagamento' },
  aguardando_confirmacao: { c: '#ea7317', bg: '#ffe8d4', short: 'Confirmar PIX' },
  em_atendimento: { c: '#2f6fe4', bg: '#e2ecff', short: 'Em atendimento' },
  concluido: { c: '#7a3394', bg: '#f1e4f7', short: 'Concluído' },
  nao_compareceu: { c: '#8b7b92', bg: '#efe9f1', short: 'Não compareceu' },
  cancelado: { c: '#d24646', bg: '#fde5e5', short: 'Cancelado' },
};
const ORDER = ['confirmado', 'aguardando_pagamento', 'aguardando_confirmacao', 'em_atendimento', 'concluido', 'nao_compareceu', 'cancelado'];
const INACTIVE = ['cancelado', 'nao_compareceu'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WD_LONG = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const minOf = (iso: string) => hmToMin(fmtTimeBR(iso));
const nowMinBR = () => { const d = new Date(Date.now() - 3 * 3600_000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const plural = (n: number) => `${n} ${n === 1 ? 'agendamento' : 'agendamentos'}`;
const STATUS_COLOR: Record<string, string> = { confirmado: 'bg-green-100 text-green-800', aguardando_pagamento: 'bg-amber-100 text-amber-800', aguardando_confirmacao: 'bg-amber-100 text-amber-800', em_atendimento: 'bg-blue-100 text-blue-800', concluido: 'bg-nude-100 text-nude-700', cancelado: 'bg-red-100 text-red-700', nao_compareceu: 'bg-red-100 text-red-700' };

function BookingRow({ b, reload, forceOpen = false }: { b: B; reload: () => void; forceOpen?: boolean }) {
  const [open, setOpen] = useState(forceOpen), [msg, setMsg] = useState(''), [ok, setOk] = useState('');
  const [re, setRe] = useState({ date: dateOfInstant(b.start_at), time: fmtTimeBR(b.start_at) });
  const [pay, setPay] = useState({ method: 'pix', value: ((b.total_cents - b.paid_cents) / 100).toFixed(2) });
  const [reason, setReason] = useState('');
  const balance = b.total_cents - b.paid_cents;
  const pendingPix = (b.payments ?? []).find((x) => x.provider === 'manual' && x.status === 'pendente');
  const awaitingMoney = ['aguardando_pagamento', 'aguardando_confirmacao'].includes(b.status) && b.deposit_cents > 0;
  const needsPix = awaitingMoney && !!pendingPix;
  useEffect(() => { if (forceOpen) setOpen(true); }, [forceOpen]);
  async function act(fn: () => Promise<unknown>, done: string) { setMsg(''); setOk(''); try { await fn(); setOk(done); reload(); } catch (e) { setMsg((e as Error).message); } }
  const patch = (json: object) => api(`/api/admin/bookings/${b.id}`, { method: 'PATCH', json });
  return (
    <div id={`bk-${b.id}`} className="scroll-mt-24"><Card className={`!p-3 transition ${forceOpen ? 'ring-2 ring-rose-400' : ''}`}>
      <button className="flex w-full items-center justify-between gap-2 text-left" onClick={() => setOpen(!open)}>
        <span className="flex items-center gap-2"><i className="h-3 w-3 shrink-0 rounded-full" style={{ background: (PAL[b.status] ?? PAL.confirmado).c }} /><span><b>{fmtTimeBR(b.start_at)}–{fmtTimeBR(b.end_at)}</b> · {b.customers.name} · {b.service_name}</span></span>
        <span className={`shrink-0 rounded-full px-2 py-1 text-xs ${STATUS_COLOR[b.status]}`}>{needsPix && b.status === 'aguardando_confirmacao' ? 'Confirmar PIX' : STATUS_LABEL[b.status]}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 border-t border-rose-100 pt-3 text-sm">
          <p>WhatsApp: <a className="text-rose-600 underline" href={`https://wa.me/${b.customers.phone_e164}`} target="_blank" rel="noreferrer">{b.customers.phone_e164}</a> · Código {b.public_code}</p>
          <p>Total {brl(b.total_cents)} · Sinal {brl(b.deposit_cents)} · Recebido {brl(b.paid_cents)} · <b>Saldo {brl(balance)}</b></p>
          {awaitingMoney && (
            <div className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 ${b.status === 'aguardando_confirmacao' ? 'border border-amber-300 bg-amber-50' : 'bg-rose-50'}`}>
              <span>{b.status === 'aguardando_confirmacao' ? <b>A cliente informou que pagou o PIX.</b> : <b>Aguardando o PIX do sinal.</b>} Confira o valor de <b>{brl(pendingPix?.amount_cents ?? b.deposit_cents)}</b> na sua conta (código {b.public_code}) e confirme.</span>
              <Btn onClick={() => confirm(`Confirmar que ${brl(pendingPix?.amount_cents ?? b.deposit_cents)} caiu na sua conta?`) && act(() => api(`/api/admin/bookings/${b.id}/confirm-payment`, { method: 'POST', json: {} }), 'Pagamento confirmado e reserva confirmada.')}>Confirmar recebimento</Btn>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <select className={`${inputCls} !w-auto`} value={b.status} onChange={(e) => e.target.value !== 'cancelado' && act(() => patch({ status: e.target.value }), 'Status atualizado.')}>
              {Object.entries(STATUS_LABEL).filter(([k]) => k !== 'cancelado' || b.status === 'cancelado').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {balance > 0 && !['cancelado'].includes(b.status) && (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Registrar pagamento do saldo"><input className={`${inputCls} !w-28`} value={pay.value} onChange={(e) => setPay({ ...pay, value: e.target.value })} inputMode="decimal" /></Field>
              <select className={`${inputCls} !w-auto`} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{Object.entries(METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <Btn onClick={() => act(() => api(`/api/admin/bookings/${b.id}/payments`, { method: 'POST', json: { method: pay.method, amount_cents: Math.round(parseFloat(pay.value.replace(',', '.')) * 100) } }), 'Pagamento registrado.')}>Registrar</Btn>
            </div>)}
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Reagendar"><input type="date" className={`${inputCls} !w-40`} value={re.date} onChange={(e) => setRe({ ...re, date: e.target.value })} /></Field>
            <input type="time" className={`${inputCls} !w-28`} value={re.time} onChange={(e) => setRe({ ...re, time: e.target.value })} />
            <Btn variant="ghost" onClick={() => act(() => patch(re), 'Reagendado.')}>Reagendar</Btn>
          </div>
          {!['cancelado', 'concluido'].includes(b.status) && (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Cancelar (registrar motivo)"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motivo" /></Field>
              <Btn variant="danger" disabled={reason.length < 3} onClick={() => confirm('Cancelar este agendamento? O histórico financeiro será mantido.') && act(() => patch({ status: 'cancelado', reason }), 'Cancelado e registrado.')}>Cancelar</Btn>
            </div>)}
          {b.status === 'cancelado' && b.paid_cents === 0 && <Btn variant="danger" onClick={() => confirm('Excluir este agendamento de vez? Isso não pode ser desfeito.') && act(() => api(`/api/admin/bookings/${b.id}`, { method: 'DELETE' }), 'Excluído.')}>Excluir de vez</Btn>}
          <Msg error={msg} ok={ok} />
        </div>
      )}
    </Card></div>
  );
}

function NewBooking({ done }: { done: () => void }) {
  const { data } = useApi<{ services: { id: string; name: string }[] }>('/api/admin/services');
  const [f, setF] = useState({ serviceId: '', date: todayBR(), time: '09:00', name: '', phone: '', notes: '' });
  const [msg, setMsg] = useState('');
  return (
    <Card className="space-y-3">
      <h2 className="text-base font-semibold">Novo atendimento manual</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Procedimento"><select className={inputCls} value={f.serviceId} onChange={(e) => setF({ ...f, serviceId: e.target.value })}><option value="">Selecione…</option>{data?.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <div className="flex gap-2"><Field label="Data"><input type="date" className={inputCls} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field><Field label="Hora"><input type="time" className={inputCls} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field></div>
        <Field label="Nome"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="WhatsApp"><input className={inputCls} inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      </div>
      <Msg error={msg} />
      <Btn onClick={async () => { setMsg(''); try { await api('/api/admin/bookings', { method: 'POST', json: f }); setF({ ...f, name: '', phone: '' }); done(); } catch (e) { setMsg((e as Error).message); } }}>Adicionar</Btn>
    </Card>
  );
}

type Hours = { weekday: number; active: boolean; open_time: string; close_time: string };
type Sun = { date: string; open_time: string; close_time: string };
const HOUR_PX = 64;

/** Resumo do período: total e quantos de cada situação (com as cores da legenda). */
function Summary({ list, label }: { list: B[]; label: string }) {
  const active = list.filter((b) => !INACTIVE.includes(b.status));
  const mins = active.reduce((t, b) => t + (minOf(b.end_at) - minOf(b.start_at)), 0);
  const counts = ORDER.map((k) => [k, list.filter((b) => b.status === k).length] as const).filter(([, n]) => n > 0);
  return (
    <Card className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <div className="mr-auto">
        <p className="text-xs uppercase tracking-wider text-nude-700">{label}</p>
        <p className="font-display text-3xl font-bold leading-none text-rose-600">{active.length}<span className="ml-2 font-sans text-sm font-medium text-nude-700">{active.length === 1 ? 'agendamento' : 'agendamentos'}{mins > 0 && ` · ${Math.floor(mins / 60)}h${mins % 60 ? String(mins % 60).padStart(2, '0') : ''} ocupadas`}</span></p>
      </div>
      <div className="flex flex-wrap gap-2">
        {counts.length === 0 ? <span className="text-sm text-nude-700">Nenhum agendamento neste período.</span> : counts.map(([k, n]) => (
          <span key={k} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold" style={{ background: PAL[k].bg, color: PAL[k].c }}>
            <i className="h-2.5 w-2.5 rounded-full" style={{ background: PAL[k].c }} />{n} {PAL[k].short}
          </span>))}
      </div>
    </Card>
  );
}

/** Linha do tempo de um ou mais dias (dia = 1 coluna, semana = 6 colunas). */
function Timeline({ days, list, hours, sundays, selected, onPick, onDay }: { days: string[]; list: B[]; hours: Hours[]; sundays: Sun[]; selected: string | null; onPick: (b: B) => void; onDay: (d: string) => void }) {
  const win = (d: string): [number, number] | null => { if (weekdayOf(d) === 0) { const x = sundays.find((y) => y.date === d); return x ? [hmToMin(x.open_time), hmToMin(x.close_time)] : null; } const h = hours.find((y) => y.weekday === weekdayOf(d) && y.active); return h ? [hmToMin(h.open_time), hmToMin(h.close_time)] : null; };
  const today = todayBR();
  const shown = list.filter((b) => b.status !== 'cancelado');
  let start = 24 * 60, end = 0;
  for (const d of days) { const w = win(d); if (w) { start = Math.min(start, w[0]); end = Math.max(end, w[1]); } }
  for (const b of shown) { start = Math.min(start, minOf(b.start_at)); end = Math.max(end, minOf(b.end_at)); }
  if (end <= start) { start = 8 * 60; end = 19 * 60; }
  start = Math.floor(start / 60) * 60; end = Math.ceil(end / 60) * 60;
  const H = ((end - start) / 60) * HOUR_PX;
  const y = (m: number) => ((m - start) / 60) * HOUR_PX;
  const ticks = Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60);
  const multi = days.length > 1;
  const [now, setNow] = useState<number | null>(null); // só no aparelho, para não divergir do servidor
  useEffect(() => { setNow(nowMinBR()); const t = setInterval(() => setNow(nowMinBR()), 60_000); return () => clearInterval(t); }, []);
  return (
    <Card className="!p-0 overflow-hidden">
      <div className="overflow-x-auto">
        <div style={{ minWidth: multi ? 680 : 0 }}>
          {multi && (
            <div className="grid border-b border-rose-100 bg-rose-50/60" style={{ gridTemplateColumns: `52px repeat(${days.length}, 1fr)` }}>
              <div />
              {days.map((d) => { const n = shown.filter((b) => dateOfInstant(b.start_at) === d && !INACTIVE.includes(b.status)).length; return (
                <button key={d} onClick={() => onDay(d)} className={`px-1 py-2 text-center transition hover:bg-rose-100 ${d === today ? 'text-rose-600' : 'text-nude-900'}`}>
                  <div className="text-[11px] uppercase tracking-wider text-nude-700">{WD[weekdayOf(d)]}</div>
                  <div className={`mx-auto mt-0.5 grid h-8 w-8 place-items-center rounded-full text-base font-semibold ${d === today ? 'bg-rose-600 text-white' : ''}`}>{+d.slice(8)}</div>
                  <div className={`mt-1 text-[11px] font-semibold ${n ? 'text-rose-600' : 'text-nude-700/60'}`}>{n ? plural(n) : 'livre'}</div>
                </button>); })}
            </div>)}
          <div className="relative grid" style={{ gridTemplateColumns: `52px repeat(${days.length}, 1fr)`, height: H + 16 }}>
            <div className="relative">
              {ticks.map((t) => <span key={t} className="absolute right-2 -translate-y-1/2 text-[11px] font-medium text-nude-700" style={{ top: y(t) + 8 }}>{String(t / 60).padStart(2, '0')}:00</span>)}
            </div>
            {days.map((d) => {
              const open = win(d);
              const items = shown.filter((b) => dateOfInstant(b.start_at) === d);
              return (
                <div key={d} className="relative border-l border-rose-100" style={{ marginTop: 8, height: H }}>
                  {/* fora do expediente em listras */}
                  <div className="absolute inset-0" style={{ background: 'repeating-linear-gradient(135deg,#faf6f3 0 6px,#f3ebf5 6px 12px)' }} />
                  {open && <div className="absolute inset-x-0 bg-white" style={{ top: y(open[0]), height: y(open[1]) - y(open[0]) }} />}
                  {ticks.map((t) => <div key={t} className="absolute inset-x-0 border-t border-rose-100" style={{ top: y(t) }} />)}
                  {ticks.slice(0, -1).map((t) => <div key={`h${t}`} className="absolute inset-x-0 border-t border-dashed border-rose-50" style={{ top: y(t + 30) }} />)}
                  {d === today && now !== null && now >= start && now <= end && (
                    <div className="absolute inset-x-0 z-20 flex items-center" style={{ top: y(now) }}><i className="-ml-1.5 h-3 w-3 rounded-full bg-rose-600" /><span className="h-0.5 flex-1 bg-rose-600" /></div>)}
                  {items.map((b) => {
                    const p = PAL[b.status] ?? PAL.confirmado, s = minOf(b.start_at), e = Math.max(minOf(b.end_at), s + 20), tall = y(e) - y(s) >= 46;
                    return (
                      <button key={b.id} onClick={() => onPick(b)} title={`${fmtTimeBR(b.start_at)}–${fmtTimeBR(b.end_at)} · ${b.customers.name} · ${b.service_name} · ${STATUS_LABEL[b.status]}`}
                        className={`absolute left-1 right-1 z-10 overflow-hidden rounded-xl px-2 py-1 text-left shadow-sm transition hover:z-30 hover:-translate-y-0.5 hover:shadow-md ${selected === b.id ? 'ring-2 ring-offset-1' : ''} ${b.status === 'nao_compareceu' ? 'opacity-70' : ''}`}
                        style={{ top: y(s) + 1, height: y(e) - y(s) - 2, background: p.bg, borderLeft: `4px solid ${p.c}`, color: '#2d1538', ['--tw-ring-color' as string]: p.c }}>
                        <div className="truncate text-[11px] font-bold" style={{ color: p.c }}>{fmtTimeBR(b.start_at)}–{fmtTimeBR(b.end_at)}</div>
                        <div className={`truncate font-semibold leading-tight ${multi ? 'text-xs' : 'text-sm'}`}>{b.customers.name}</div>
                        {tall && <div className="truncate text-[11px] text-nude-700">{b.service_name}</div>}
                        {!multi && y(e) - y(s) >= 84 && <div className="mt-0.5 truncate text-[10px] font-semibold uppercase tracking-wide" style={{ color: p.c }}>{p.short}</div>}
                      </button>);
                  })}
                </div>);
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}

/** Mês: número de agendamentos em destaque, cor mais forte nos dias cheios e horários coloridos. */
function MonthGrid({ month, list, sundays, onDay }: { month: string; list: B[]; sundays: Sun[]; onDay: (d: string) => void }) {
  const today = todayBR();
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const days: string[] = [];
  // a coluna de domingo aparece quando há domingo liberado (ou atendimento num domingo) no mês
  let sun = false;
  for (let d = `${month}-01`; d <= last; d = addDays(d, 1)) if (weekdayOf(d) === 0 && (sundays.some((x) => x.date === d) || list.some((b) => dateOfInstant(b.start_at) === d))) sun = true;
  for (let d = `${month}-01`; d <= last; d = addDays(d, 1)) if (sun || weekdayOf(d) !== 0) days.push(d);
  const per = (d: string) => list.filter((b) => dateOfInstant(b.start_at) === d && b.status !== 'cancelado');
  const max = Math.max(1, ...days.map((d) => per(d).filter((b) => !INACTIVE.includes(b.status)).length));
  return (
    <Card className="!p-2 sm:!p-4">
      <div className={`grid ${sun ? 'grid-cols-7' : 'grid-cols-6'} gap-1.5 sm:gap-2`}>
        {(sun ? WD : WORK).map((w) => <div key={w} className={`pb-1 text-center text-[11px] font-semibold uppercase tracking-wider ${w === WD[0] ? 'text-rose-600' : 'text-nude-700'}`}>{w}</div>)}
        {Array(days.length ? weekdayOf(days[0]) - (sun ? 0 : 1) : 0).fill(0).map((_, i) => <div key={`b${i}`} />)}
        {days.map((d) => {
          const items = per(d), n = items.filter((b) => !INACTIVE.includes(b.status)).length, a = n / max, past = d < today;
          const domFechado = weekdayOf(d) === 0 && !sundays.some((x) => x.date === d) && !items.length;
          if (domFechado) return <div key={d} className="grid min-h-[96px] place-items-center rounded-2xl border border-dashed border-rose-100 text-xs text-nude-700/50 sm:min-h-[118px]">{+d.slice(8)}</div>;
          return (
            <button key={d} onClick={() => onDay(d)}
              className={`group flex min-h-[96px] flex-col rounded-2xl border p-1.5 text-left transition hover:-translate-y-0.5 hover:shadow-lift sm:min-h-[118px] sm:p-2 ${d === today ? 'ring-2 ring-rose-500 ring-offset-1' : ''} ${past ? 'opacity-75' : ''}`}
              style={{ borderColor: n ? `rgba(122,51,148,${0.25 + a * 0.45})` : '#efe5f2', background: n ? `rgba(163,95,189,${0.07 + a * 0.22})` : '#fff' }}>
              <div className="flex items-start justify-between gap-1">
                <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-semibold ${d === today ? 'bg-rose-600 text-white' : 'text-nude-900'}`}>{+d.slice(8)}</span>
              </div>
              {n > 0 && <div className="mt-1 text-center sm:hidden"><div className="font-display text-2xl font-bold leading-none text-rose-600">{n}</div><div className="text-[9px] font-semibold uppercase tracking-wide text-nude-700">{n === 1 ? 'agend.' : 'agends.'}</div></div>}
              <div className="-mt-6 hidden justify-end sm:flex">
                {n > 0 && <span className="hidden rounded-full bg-rose-600 px-2 text-[11px] font-bold leading-5 text-white sm:inline">{n}</span>}
              </div>
              <div className="mt-auto flex flex-wrap justify-center gap-1 pb-1 sm:hidden">
                {items.slice(0, 8).map((b) => <i key={b.id} className="h-2 w-2 rounded-full" style={{ background: (PAL[b.status] ?? PAL.confirmado).c }} />)}
              </div>
              <div className="mt-1 hidden flex-col gap-0.5 overflow-hidden sm:flex">
                {items.slice(0, 3).map((b) => { const p = PAL[b.status] ?? PAL.confirmado; return (
                  <span key={b.id} className="truncate rounded-md px-1 text-[10px] font-semibold leading-4 sm:text-[11px]" style={{ background: p.bg, color: p.c, boxShadow: `inset 2px 0 0 ${p.c}` }}>
                    {fmtTimeBR(b.start_at)}<span className="hidden font-medium text-nude-900 sm:inline"> {b.customers.name.split(' ')[0]}</span>
                  </span>); })}
                {items.length > 3 && <span className="text-[10px] font-semibold text-rose-600">+{items.length - 3} mais</span>}
              </div>
            </button>);
        })}
      </div>
    </Card>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-xs text-nude-700">
      {ORDER.filter((k) => k !== 'cancelado').map((k) => <span key={k} className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: PAL[k].c }} />{PAL[k].short}</span>)}
      <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-4 rounded" style={{ background: 'repeating-linear-gradient(135deg,#faf6f3 0 3px,#e9dcee 3px 6px)' }} />Fora do expediente</span>
    </div>
  );
}

export default function Agenda() {
  const [view, setView] = useState<'dia' | 'semana' | 'mes'>('dia');
  const [day, setDay] = useState(todayBR());
  const [showNew, setShowNew] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  // abre direto no dia vindo do Início (?dia=AAAA-MM-DD)
  useEffect(() => { const d = new URLSearchParams(window.location.search).get('dia'); if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) setDay(d); }, []);
  const mon = addDays(day, -((weekdayOf(day) + 6) % 7));
  const month = day.slice(0, 7);
  const range = view === 'dia' ? [day, day] : view === 'semana' ? [mon, addDays(mon, 6)] : [`${month}-01`, addDays(`${shiftMonth(month, 1)}-01`, -1)];
  const { data, error, reload } = useApi<{ bookings: B[] }>(`/api/admin/bookings?from=${range[0]}&to=${range[1]}`);
  const { data: av } = useApi<{ hours: Hours[] }>('/api/admin/availability');
  const list = data?.bookings ?? [];
  const hours = av?.hours ?? [];
  const { data: st } = useApi<{ settings: { sundays?: { open: Sun[] } } }>('/api/admin/settings');
  const sundays = st?.settings.sundays?.open ?? [];
  const isOpenSun = (d: string) => sundays.some((x) => x.date === d);
  const step = (n: number) => { setSel(null); const nx = addDays(day, n); setDay(view === 'mes' ? `${shiftMonth(month, n)}-01` : view === 'semana' ? addDays(day, n * 7) : weekdayOf(nx) === 0 && !isOpenSun(nx) ? addDays(day, n * 2) : nx); };
  const byDay = (d: string) => list.filter((b) => dateOfInstant(b.start_at) === d);
  const sunOfWeek = addDays(mon, 6);
  const week = Array.from({ length: isOpenSun(sunOfWeek) || list.some((b) => dateOfInstant(b.start_at) === sunOfWeek) ? 7 : 6 }, (_, i) => addDays(mon, i));
  const openDay = (d: string) => { setSel(null); setDay(d); setView('dia'); };
  const pick = (b: B) => { setSel(b.id); if (view !== 'dia') { setDay(dateOfInstant(b.start_at)); setView('dia'); } setTimeout(() => document.getElementById(`bk-${b.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80); };
  const title = view === 'dia' ? `${WD_LONG[weekdayOf(day)]}, ${+day.slice(8)} de ${MONTHS[+day.slice(5, 7) - 1]}`
    : view === 'semana' ? `${+mon.slice(8)} de ${MONTHS[+mon.slice(5, 7) - 1]} a ${+week[week.length - 1].slice(8)} de ${MONTHS[+week[week.length - 1].slice(5, 7) - 1]}`
    : `${MONTHS[+month.slice(5) - 1][0].toUpperCase()}${MONTHS[+month.slice(5) - 1].slice(1)} de ${month.slice(0, 4)}`;

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full bg-rose-50 p-1">
            {(['dia', 'semana', 'mes'] as const).map((v) => <button key={v} onClick={() => { setView(v); setSel(null); }} className={`min-h-10 rounded-full px-4 text-sm font-medium transition ${view === v ? 'bg-rose-600 text-white shadow-md shadow-rose-600/25' : 'text-rose-700 hover:bg-white'}`}>{v === 'mes' ? 'Mês' : v[0].toUpperCase() + v.slice(1)}</button>)}
          </div>
          <Btn variant="ghost" onClick={() => step(-1)} aria-label="Anterior">‹</Btn>
          <Btn variant="ghost" onClick={() => { setSel(null); setDay(todayBR()); }}>Hoje</Btn>
          <Btn variant="ghost" onClick={() => step(1)} aria-label="Próximo">›</Btn>
          <input type="date" className={`${inputCls} !w-40`} value={day} onChange={(e) => e.target.value && (setSel(null), setDay(e.target.value))} />
          <Btn className="ml-auto" onClick={() => setShowNew(!showNew)}>+ Atendimento</Btn>
        </div>
        <h1 className="font-display text-2xl font-bold text-nude-900">{title}</h1>
      </Card>
      {showNew && <NewBooking done={() => { reload(); setShowNew(false); }} />}
      <Msg error={error} />
      <Summary list={list} label={view === 'dia' ? 'Neste dia' : view === 'semana' ? 'Nesta semana' : 'Neste mês'} />
      <Legend />
      {view === 'mes' ? <MonthGrid month={month} list={list} sundays={sundays} onDay={openDay} />
        : <Timeline days={view === 'dia' ? [day] : week} list={list} hours={hours} sundays={sundays} selected={sel} onPick={pick} onDay={openDay} />}
      {view === 'dia' && (
        <section className="space-y-2">
          <h2 className="px-1 text-sm font-semibold text-nude-900">Detalhes do dia <span className="font-normal text-nude-700">· toque num horário para abrir</span></h2>
          {byDay(day).length === 0 ? <p className="px-1 text-sm text-nude-700">Sem atendimentos.</p> : byDay(day).map((b) => <BookingRow key={b.id} b={b} reload={reload} forceOpen={sel === b.id} />)}
        </section>)}
    </div>
  );
}

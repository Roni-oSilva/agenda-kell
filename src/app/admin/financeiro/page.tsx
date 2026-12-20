'use client';
import { useEffect, useMemo, useState } from 'react';
import { inputCls, METHOD_LABEL, Msg, useApi } from '@/lib/client';
import { addDays, brl, fmtDateBR, fmtTimeBR, todayBR } from '@/lib/time';

type Row = { period: string; cents: number };
type F = {
  received_cents: number; expected_cents: number; deposits_cents: number; full_payments_cents: number; balance_received_cents: number; pending_cents: number; completed: number; canceled: number; no_show: number;
  daily: Row[]; weekly: Row[]; monthly: Row[]; top_services: { name: string; count: number }[]; by_method: { name: string; count: number; cents: number }[];
  history: { booking_id: string; method: string; kind: string; amount_cents: number; paid_at: string; service_name: string }[];
  prev_received_cents?: number; period_days?: number;
};

// Paleta do financeiro: mesmas cores claras do painel (lilás, roxo e rosa)
const C = { card2: '#f7f0fa', line: 'rgba(122,51,148,.12)', muted: '#806b8c', ink: '#2d1538', lilac: '#a36bdc', pink: '#e24f9b', gold: '#d9982f', up: '#d4f3a8', upInk: '#2f6b12', down: '#ffd3dc', downInk: '#b3263f' };
const KIND: Record<string, { l: string; c: string }> = { sinal: { l: 'Sinal', c: C.lilac }, integral: { l: 'Integral', c: C.pink }, saldo: { l: 'Saldo', c: C.gold } };
const METHOD_STYLE: Record<string, { g: string; ic: string }> = {
  pix: { g: 'linear-gradient(135deg,#52e0cf,#2a9d8f)', ic: '◆' },
  credit_card: { g: 'linear-gradient(135deg,#b88cff,#6b3fd1)', ic: '▭' },
  debit_card: { g: 'linear-gradient(135deg,#ff9fd0,#d0428e)', ic: '▭' },
  cash: { g: 'linear-gradient(135deg,#ffe08a,#e0a43a)', ic: '$' },
  other: { g: 'linear-gradient(135deg,#c7bdd3,#7d7089)', ic: '•' },
};
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const reais = (c: number) => { const [i, d] = (c / 100).toFixed(2).split('.'); return { i: Number(i).toLocaleString('pt-BR'), d }; };
const pct = (a: number, b: number) => (b > 0 ? ((a - b) / b) * 100 : a > 0 ? 100 : 0);

/** Número que sobe até o valor (só na primeira exibição). */
function useCount(target: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setV(target); return; }
    let raf = 0; const t0 = performance.now(), from = 0;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); setV(Math.round(from + (target - from) * e)); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

function Money({ cents, big = false, sign = '' }: { cents: number; big?: boolean; sign?: string }) {
  const v = useCount(cents), { i, d } = reais(Math.abs(v));
  return <span className="tabular-nums tracking-tight"><span className={big ? 'text-[13px] align-top font-semibold opacity-70' : 'text-[11px] align-top font-semibold opacity-60'}>R$</span> {sign}{i}<span className={big ? 'text-[0.55em] align-top' : 'text-[0.6em] align-top'}>,{d}</span></span>;
}

function Chip({ v }: { v: number }) {
  const up = v >= 0;
  return <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: up ? C.up : C.down, color: up ? C.upInk : C.downInk }}>{up ? '+' : ''}{v.toFixed(1).replace('.', ',')}%</span>;
}

const Panel = ({ children, className = '', d = 0 }: { children: React.ReactNode; className?: string; d?: number }) => (
  <section className={`fin-in rounded-[26px] border border-white/70 bg-white/85 p-4 text-nude-900 shadow-glass backdrop-blur-sm sm:p-5 ${className}`} style={{ animationDelay: `${d}ms` }}>{children}</section>
);

/** Fluxo de recebimentos: barras com destaque e balão na barra escolhida. */
function Flow({ rows, label }: { rows: Row[]; label: (p: string) => string }) {
  const data = rows.slice(-7);
  const [sel, setSel] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => { setShown(false); const t = setTimeout(() => setShown(true), 60); setSel(null); return () => clearTimeout(t); }, [rows]);
  if (!data.length) return <p className="py-14 text-center text-sm" style={{ color: C.muted }}>Sem recebimentos neste período.</p>;
  const max = Math.max(...data.map((r) => r.cents), 1), act = sel ?? data.length - 1;
  return (
    <div className="flex h-56 items-end gap-2 sm:gap-3">
      {data.map((r, i) => {
        const h = Math.max(8, (r.cents / max) * 100), on = i === act, prev = data[i - 1];
        return (
          <button key={r.period} onClick={() => setSel(i)} onMouseEnter={() => setSel(i)} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            {on && (
              <span className="absolute z-10 -translate-y-2 whitespace-nowrap rounded-2xl px-2.5 py-1.5 text-[11px] font-semibold shadow-xl" style={{ bottom: `calc(${h}% + 18px)`, background: C.ink }}>
                <span className="block text-white">{brl(r.cents)}</span>
                {prev && <span className="block" style={{ color: r.cents >= prev.cents ? '#c8f06e' : '#ff8fa3' }}>{r.cents >= prev.cents ? '▲' : '▼'} {Math.abs(pct(r.cents, prev.cents)).toFixed(0)}%</span>}
              </span>)}
            <span className="relative w-full overflow-hidden rounded-2xl transition-[height,background] duration-700 ease-out" style={{ height: shown ? `${h}%` : '6%', background: on ? 'linear-gradient(180deg,#b06ad0,#5a2470)' : 'linear-gradient(180deg,#efe2f5,#dcc6e8)', transitionDelay: `${i * 70}ms` }}>
              {on && <i className="absolute left-1/2 top-2 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-white/90 bg-white/30" />}
              <span className={`absolute inset-x-0 bottom-2 text-center text-[10px] font-semibold sm:text-[11px] ${on ? 'text-white' : 'text-rose-700'}`}>{(r.cents / 100) >= 1000 ? `${((r.cents / 100) / 1000).toFixed(1).replace('.', ',')}k` : Math.round(r.cents / 100)}</span>
            </span>
            <span className="mt-2 text-[11px]" style={{ color: on ? C.ink : C.muted, fontWeight: on ? 700 : 400 }}>{label(r.period)}</span>
          </button>);
      })}
    </div>
  );
}

/** Composição dos recebimentos: rosca animada (sinais, integrais, saldos). */
function Donut({ parts, total }: { parts: { l: string; v: number; c: string }[]; total: number }) {
  const [go, setGo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGo(true), 120); return () => clearTimeout(t); }, []);
  const R = 54, L = 2 * Math.PI * R, gap = parts.filter((p) => p.v > 0).length > 1 ? 6 : 0;
  let acc = 0;
  return (
    <div className="relative mx-auto h-44 w-44 shrink-0">
      <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
        <circle cx="70" cy="70" r={R} fill="none" stroke="#f1e6f5" strokeWidth="16" />
        {total > 0 && parts.map((p) => {
          const len = (p.v / total) * L, off = acc; acc += len;
          if (!p.v) return null;
          return <circle key={p.l} cx="70" cy="70" r={R} fill="none" stroke={p.c} strokeWidth="16" strokeLinecap="round"
            strokeDasharray={`${go ? Math.max(0, len - gap) : 0} ${L}`} strokeDashoffset={-off} style={{ transition: 'stroke-dasharray 1s cubic-bezier(.2,.8,.2,1)' }} />;
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div><p className="text-xs" style={{ color: C.muted }}>Total</p><p className="text-xl font-bold text-nude-900"><Money cents={total} /></p></div>
      </div>
    </div>
  );
}

export default function Financeiro() {
  const hoje = todayBR();
  const [f, setF] = useState({ from: addDays(hoje, -30), to: hoje, service: '', method: '' });
  const [tab, setTab] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [filtros, setFiltros] = useState(false);
  const [tudo, setTudo] = useState(false);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const { data: d, error } = useApi<F>(`/api/admin/finance?${qs}`);
  const { data: sv } = useApi<{ services: { name: string }[] }>('/api/admin/services');
  const atalhos: [string, () => void][] = [
    ['7 dias', () => setF({ ...f, from: addDays(hoje, -6), to: hoje })],
    ['30 dias', () => setF({ ...f, from: addDays(hoje, -29), to: hoje })],
    ['Este mês', () => setF({ ...f, from: `${hoje.slice(0, 7)}-01`, to: hoje })],
    ['90 dias', () => setF({ ...f, from: addDays(hoje, -89), to: hoje })],
  ];
  const ativo = atalhos.findIndex(([, ], i) => [addDays(hoje, -6), addDays(hoje, -29), `${hoje.slice(0, 7)}-01`, addDays(hoje, -89)][i] === f.from && f.to === hoje);
  const label = (p: string) => tab === 'monthly' ? MES[+p.slice(5, 7) - 1] : `${+p.slice(8)}/${p.slice(5, 7)}`;
  const variacao = d ? pct(d.received_cents, d.prev_received_cents ?? 0) : 0;
  const parts = d ? [{ l: 'Sinais', v: d.deposits_cents, c: C.lilac }, { l: 'Integrais', v: d.full_payments_cents, c: C.pink }, { l: 'Saldos', v: d.balance_received_cents, c: C.gold }] : [];
  const partsTotal = parts.reduce((t, p) => t + p.v, 0);
  const topMax = Math.max(1, ...(d?.top_services.map((s) => s.count) ?? [1]));
  const hist = useMemo(() => (d ? (tudo ? d.history : d.history.slice(0, 6)) : []), [d, tudo]);
  const darkInput = inputCls;

  return (
    <div className="fin text-nude-900">
      <style>{`.fin-in{animation:finIn .7s cubic-bezier(.2,.8,.2,1) both}@keyframes finIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.fin-in{animation:none}}`}</style>

      {/* topo: título e períodos */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto font-display text-4xl font-semibold text-rose-600">Meu Financeiro</h1>
        <div className="flex w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full p-1 sm:w-auto [scrollbar-width:none]" style={{ background: 'rgba(255,255,255,.85)', border: '1px solid rgba(255,255,255,.7)' }}>
          {atalhos.map(([l, fn], i) => (
            <button key={l} onClick={fn} className={`min-h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition ${ativo === i ? 'bg-rose-600 text-white shadow-md shadow-rose-600/25' : 'text-rose-700 hover:bg-rose-50'}`}>{l}</button>))}
          <button onClick={() => setFiltros(!filtros)} aria-expanded={filtros} className={`ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-full transition ${filtros ? 'bg-rose-600 text-white' : 'text-rose-700 hover:bg-rose-50'}`} title="Filtros">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
          </button>
        </div>
      </div>
      {filtros && (
        <div className="fin-in mb-4 grid gap-2 rounded-[22px] border border-white/70 bg-white/85 p-3 shadow-glass sm:grid-cols-4">
          <label className="text-xs" style={{ color: C.muted }}>De<input type="date" className={darkInput} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
          <label className="text-xs" style={{ color: C.muted }}>Até<input type="date" className={darkInput} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
          <label className="text-xs" style={{ color: C.muted }}>Procedimento<select className={darkInput} value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}><option value="">Todos</option>{sv?.services.map((s) => <option key={s.name}>{s.name}</option>)}</select></label>
          <label className="text-xs" style={{ color: C.muted }}>Forma de pagamento<select className={darkInput} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option value="">Todas</option>{Object.entries(METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>)}
      <Msg error={error} />
      {!d && !error && <p className="py-20 text-center text-sm" style={{ color: C.muted }}>Carregando…</p>}

      {d && (
        <div className="grid items-start gap-3 lg:grid-cols-[1fr_340px] lg:gap-4">
        <div className="grid gap-3 md:grid-cols-2 lg:gap-4">
          {/* saldo principal */}
          <section className="fin-in relative overflow-hidden rounded-[26px] p-5 text-[#24123a]" style={{ background: 'linear-gradient(135deg,#f6e3ff 0%,#dcb2ff 45%,#ffa9d6 100%)' }}>
            <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rotate-12 rounded-[40px] bg-white/25" />
            <div className="pointer-events-none absolute -bottom-16 right-10 h-40 w-40 rotate-45 rounded-[40px] bg-white/15" />
            <p className="relative text-sm font-semibold">Total recebido</p>
            <p className="relative mt-1 text-[38px] font-bold leading-none sm:text-[44px]"><Money cents={d.received_cents} big /></p>
            <p className="relative mt-2 text-xs font-medium opacity-75">{variacao >= 0 ? '+' : ''}{brl(d.received_cents - (d.prev_received_cents ?? 0))} em relação aos {d.period_days ?? 30} dias anteriores</p>
            <div className="relative mt-6 flex flex-wrap items-center gap-2">
              <a href="/admin/agenda" className="rounded-full px-4 py-2.5 text-xs font-semibold transition hover:scale-[1.03]" style={{ background: '#5a2470', color: '#fff' }}>Ver agenda</a>
              <button onClick={() => setTudo(true)} className="rounded-full bg-white/80 px-4 py-2.5 text-xs font-semibold transition hover:bg-white">Ver recebimentos</button>
              <span className="ml-auto"><Chip v={variacao} /></span>
            </div>
          </section>

          {/* previsto e pendente */}
          <div className="grid gap-3 lg:gap-4">
            <Panel d={80}>
              <p className="text-sm" style={{ color: C.muted }}>Faturamento previsto</p>
              <p className="mt-1 text-2xl font-bold"><Money cents={d.expected_cents} /></p>
              <div className="mt-2 flex items-center justify-between text-xs" style={{ color: C.muted }}><span>{d.completed} {d.completed === 1 ? 'atendimento concluído' : 'atendimentos concluídos'}</span><span className="rounded-full px-2 py-0.5 font-bold" style={{ background: C.up, color: C.upInk }}>{d.expected_cents ? Math.round((d.received_cents / d.expected_cents) * 100) : 0}% recebido</span></div>
            </Panel>
            <Panel d={140}>
              <p className="text-sm" style={{ color: C.muted }}>A receber</p>
              <p className="mt-1 text-2xl font-bold"><Money cents={d.pending_cents} /></p>
              <div className="mt-2 flex items-center justify-between text-xs" style={{ color: C.muted }}><span>{d.canceled} cancelados · {d.no_show} faltas</span><span className="rounded-full px-2 py-0.5 font-bold" style={{ background: C.down, color: C.downInk }}>pendente</span></div>
            </Panel>
          </div>

          {/* fluxo */}
          <Panel d={260}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-sans text-base font-semibold">Fluxo de recebimentos</h2>
              <div className="flex rounded-full p-0.5" style={{ background: C.card2 }}>
                {(['daily', 'weekly', 'monthly'] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${tab === t ? 'bg-rose-600 text-white' : 'text-rose-700'}`}>{{ daily: 'Diário', weekly: 'Semanal', monthly: 'Mensal' }[t]}</button>)}
              </div>
            </div>
            <Flow rows={d[tab]} label={label} />
          </Panel>

          {/* composição */}
          <Panel d={320}>
            <div className="mb-3 flex items-center justify-between"><h2 className="font-sans text-base font-semibold">Composição</h2><span className="rounded-full px-3 py-1 text-[11px] font-semibold" style={{ background: C.card2, color: C.muted }}>{d.period_days ?? 30} dias</span></div>
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <Donut parts={parts} total={partsTotal} />
              <ul className="grid flex-1 grid-cols-1 gap-3 text-sm">
                {parts.map((p) => (
                  <li key={p.l} className="flex items-center gap-2">
                    <i className="h-6 w-1.5 rounded-full" style={{ background: p.c }} />
                    <span className="flex-1"><span className="block text-xs" style={{ color: C.muted }}>{p.l}</span><b>{brl(p.v)}</b></span>
                    <span className="text-xs font-bold" style={{ color: p.c }}>{partsTotal ? Math.round((p.v / partsTotal) * 100) : 0}%</span>
                  </li>))}
              </ul>
            </div>
          </Panel>

          {/* transações */}
          <Panel d={380} className="md:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-sans text-base font-semibold">Últimos recebimentos <sup style={{ color: C.muted }}>{d.history.length}</sup></h2>
              {d.history.length > 6 && <button onClick={() => setTudo(!tudo)} className="text-xs font-semibold" style={{ color: C.muted }}>{tudo ? 'Ver menos' : 'Ver todos ›'}</button>}
            </div>
            <ul className="divide-y" style={{ borderColor: C.line }}>
              {hist.map((h, i) => {
                const k = KIND[h.kind] ?? { l: h.kind, c: C.muted }, st = METHOD_STYLE[h.method] ?? METHOD_STYLE.other;
                return (
                  <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm" style={{ borderColor: C.line }}>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold text-[#1b1324]" style={{ background: st.g }}>{st.ic}</span>
                    <span className="min-w-[140px] flex-1 truncate font-medium">{h.service_name}</span>
                    <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white" style={{ background: k.c }}>{k.l}</span>
                    <span className="hidden w-40 text-xs sm:block" style={{ color: C.muted }}>{fmtDateBR(h.paid_at)} · {fmtTimeBR(h.paid_at)}</span>
                    <span className="hidden w-28 text-xs md:block" style={{ color: C.muted }}>{METHOD_LABEL[h.method] ?? h.method}</span>
                    <b className="ml-auto tabular-nums" style={{ color: '#1f9d63' }}>+{brl(h.amount_cents)}</b>
                  </li>);
              })}
              {!d.history.length && <li className="py-6 text-center text-sm" style={{ color: C.muted }}>Nenhum recebimento no período.</li>}
            </ul>
          </Panel>
        </div>
          {/* formas de pagamento como cartões empilhados */}
          <Panel d={200}>
            <div className="mb-3 flex items-center justify-between"><h2 className="font-sans text-base font-semibold">Formas de pagamento <sup style={{ color: C.muted }}>{d.by_method.length}</sup></h2></div>
            {d.by_method.length === 0 ? <p className="py-8 text-center text-sm" style={{ color: C.muted }}>Nenhum pagamento no período.</p> : (
              <div className="relative" style={{ height: 70 + Math.min(d.by_method.length, 4) * 44 }}>
                {d.by_method.slice(0, 4).map((m, i, arr) => {
                  const st = METHOD_STYLE[m.name] ?? METHOD_STYLE.other, last = i === arr.length - 1;
                  return (
                    <div key={m.name} className="absolute inset-x-0 rounded-[20px] p-4 shadow-[0_-10px_30px_-12px_rgba(0,0,0,.6)] transition-transform duration-500 hover:-translate-y-2" style={{ top: i * 44, background: st.g, zIndex: i, height: last ? 110 : 120 }}>
                      <div className="flex items-center justify-between text-[#1b1324]">
                        <span className="text-sm font-bold">{METHOD_LABEL[m.name] ?? m.name}</span>
                        <span className="text-xs font-semibold opacity-75">{m.count} {m.count === 1 ? 'pagamento' : 'pagamentos'}</span>
                      </div>
                      {last && <p className="mt-4 text-2xl font-bold text-[#1b1324]">{brl(m.cents)}</p>}
                    </div>);
                })}
              </div>)}
            {d.by_method.length > 1 && (
              <ul className="mt-3 space-y-1.5 text-sm">
                {d.by_method.map((m) => <li key={m.name} className="flex justify-between"><span style={{ color: C.muted }}>{METHOD_LABEL[m.name] ?? m.name}</span><b>{brl(m.cents)}</b></li>)}
              </ul>)}

            <div className="mb-3 mt-6 flex items-center justify-between"><h2 className="font-sans text-base font-semibold">Mais vendidos <sup style={{ color: C.muted }}>{d.top_services.length}</sup></h2></div>
            <div className="mb-3 flex -space-x-2">
              {d.top_services.slice(0, 5).map((s, i) => <span key={s.name} className="grid h-9 w-9 place-items-center rounded-full border-2 text-xs font-bold text-white" style={{ borderColor: '#fff', background: [C.lilac, C.pink, C.gold, '#3fb8a8', '#8cc63f'][i] }} title={s.name}>{s.name.trim()[0]}</span>)}
            </div>
            <ul className="space-y-2">
              {d.top_services.slice(0, 5).map((s, i) => (
                <li key={s.name} className="rounded-2xl p-3" style={{ background: C.card2 }}>
                  <div className="flex items-center gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-xs font-bold text-white" style={{ background: [C.lilac, C.pink, C.gold, '#3fb8a8', '#8cc63f'][i] }}>{i + 1}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{s.name}</span><span className="text-[11px]" style={{ color: C.muted }}>{s.count} {s.count === 1 ? 'atendimento' : 'atendimentos'}</span></span>
                  </div>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-rose-100"><i className="block h-full rounded-full transition-[width] duration-1000" style={{ width: `${(s.count / topMax) * 100}%`, background: [C.lilac, C.pink, C.gold, '#3fb8a8', '#8cc63f'][i] }} /></span>
                </li>))}
              {!d.top_services.length && <li className="text-sm" style={{ color: C.muted }}>Sem atendimentos no período.</li>}
            </ul>
          </Panel>

        </div>)}
    </div>
  );
}

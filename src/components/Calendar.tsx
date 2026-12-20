'use client';
import { useEffect, useState } from 'react';
import { addDays, brl, todayBR, weekdayOf } from '@/lib/time';
import { IconBack, IconChevron } from './Icons';

export type DayInfo = { status: string; count: number; taken?: number };
const NAMES = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb']; // domingo só aparece no mês em que algum foi liberado
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function shiftMonth(m: string, delta: number) {
  const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export default function Calendar({ month, days, selected, onSelect, onMonth, sundayFeeCents = 0 }: {
  month: string; days: Record<string, DayInfo> | null; selected: string | null; onSelect: (d: string) => void; onMonth: (m: string) => void; sundayFeeCents?: number;
}) {
  const [tip, setTip] = useState<string | null>(null); // domingo cujo "?" está aberto
  useEffect(() => { if (!tip) return; const t = setTimeout(() => setTip(null), 6000); return () => clearTimeout(t); }, [tip]);
  const first = `${month}-01`;
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  // domingo liberado no painel: o mês ganha a coluna de domingo
  const sunOpen = (d: string) => weekdayOf(d) === 0 && ['available', 'full', 'blocked'].includes(days?.[d]?.status ?? '');
  let comDomingo = false;
  for (let d = first; d <= last; d = addDays(d, 1)) if (sunOpen(d)) comDomingo = true;
  const names = comDomingo ? ['dom', ...NAMES] : NAMES;
  const days0: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) if (comDomingo || weekdayOf(d) !== 0) days0.push(d);
  const cells: (string | null)[] = [...Array(comDomingo ? weekdayOf(days0[0]) : weekdayOf(days0[0]) - 1).fill(null), ...days0];
  const cols = comDomingo ? 'grid-cols-7' : 'grid-cols-6';
  const legend: Record<string, string> = { full: 'Sem horários', blocked: 'Bloqueado', closed: 'Fechado', past: 'Passado', out_of_range: 'Fora do prazo' };
  const today = todayBR();
  const nav = 'grid h-11 w-11 place-items-center rounded-full border border-rose-200 bg-white/70 text-rose-600 transition hover:bg-rose-50 hover:scale-105 active:scale-95';
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <button type="button" aria-label="Mês anterior" onClick={() => onMonth(shiftMonth(month, -1))} className={nav}><IconBack /></button>
        <h3 key={month} className="animate-fadeIn text-2xl font-semibold capitalize text-rose-600">{MONTHS[+month.slice(5) - 1]} <span className="font-normal text-nude-700">{month.slice(0, 4)}</span></h3>
        <button type="button" aria-label="Próximo mês" onClick={() => onMonth(shiftMonth(month, 1))} className={nav}><IconChevron width={16} height={16} /></button>
      </div>
      <div className={`grid ${cols} gap-1 text-center text-[11px] font-medium uppercase tracking-widest text-nude-700`}>{names.map((n) => <div key={n} className={n === 'dom' ? 'text-rose-600' : ''}>{n}</div>)}</div>
      <div key={month} className={`mt-2 grid animate-fadeIn ${cols} gap-1.5`}>
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const info = days?.[d];
          const ok = info?.status === 'available';
          const sel = d === selected;
          const state = sel ? 'bg-gradient-to-br from-rose-600 to-rose-500 font-semibold text-white shadow-lg shadow-rose-600/30 scale-105'
            : ok ? 'bg-rose-50 font-medium text-rose-600 hover:-translate-y-0.5 hover:bg-rose-100 hover:shadow-md'
            : info?.status === 'full' ? 'bg-nude-100 text-nude-700/70 line-through decoration-rose-200'
            : info?.status === 'blocked' ? 'bg-nude-200/70 text-nude-700/60'
            : 'text-nude-200';
          const domingo = sunOpen(d); // domingo liberado ganha o "?" dourado e o aviso da taxa
          const ladoDireito = i % (comDomingo ? 7 : 6) >= (comDomingo ? 5 : 4);
          const btn = (
            <button key={d} type="button" disabled={!ok} onClick={() => onSelect(d)} title={info ? (ok ? `${info.count} horários` : legend[info.status]) : ''} aria-pressed={sel}
              className={`relative aspect-square min-h-11 rounded-2xl text-sm transition duration-300 ${state} ${d === today && !sel ? 'ring-2 ring-ouro/70' : ''}`}>
              {+d.slice(8)}
              {ok && <span className="absolute bottom-1 left-1/2 flex -translate-x-1/2 gap-0.5"><i className={`h-1 w-1 rounded-full ${sel ? 'bg-white/80' : 'bg-ouro'}`} />{!!info?.taken && <i className={`h-1 w-1 rounded-full ${sel ? 'bg-white/80' : 'bg-rose-500'}`} />}</span>}
            </button>
          );
          if (!ok) return btn; // "?" em todo dia que tem horário livre
          return (
            <div key={d} className="relative">
              {btn}
              <button type="button" aria-label={`Ver horários livres do dia ${+d.slice(8)}`} aria-expanded={tip === d} onClick={(e) => { e.stopPropagation(); setTip(tip === d ? null : d); }}
                className={`absolute -right-1 -top-1 z-10 grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold text-white shadow-md ring-2 ring-white transition hover:scale-110 ${domingo ? 'animate-pulseRing bg-ouro' : 'bg-rose-500'}`}>?</button>
              {tip === d && (
                <div role="tooltip" className={`absolute top-full z-20 mt-2 w-56 animate-fadeIn rounded-2xl bg-nude-900 p-3 text-left text-xs leading-relaxed text-white shadow-xl ${ladoDireito ? 'right-0' : 'left-0'}`}>
                  <i className={`absolute -top-1.5 h-3 w-3 rotate-45 bg-nude-900 ${ladoDireito ? 'right-4' : 'left-4'}`} />
                  {domingo ? <b className="block text-sm text-ouro-2">Domingo liberado ✨</b> : <b className="block text-sm text-ouro-2">Horários livres ✨</b>}
                  {domingo && <span className="block">Normalmente não atendemos aos domingos, mas abrimos horários neste dia.</span>}
                  <span className="mt-1 block"><b>{info?.count ?? 0}</b> {info?.count === 1 ? 'horário livre' : 'horários livres'} neste dia{info?.taken ? <> · {info.taken} já {info.taken === 1 ? 'reservado' : 'reservados'}</> : null}.</span>
                  {domingo && sundayFeeCents > 0 && <span className="mt-1 block">Taxa extra de domingo: <b className="whitespace-nowrap">+ {brl(sundayFeeCents)}</b></span>}
                  <span className="mt-1 block text-white/70">Toque no dia para escolher o horário.</span>
                </div>)}
            </div>
          );
        })}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-nude-700">
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-rose-200" />com horários</span>
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-nude-200" />sem horários ou fechado</span><span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full ring-2 ring-ouro/70" />hoje</span>
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-rose-500" />já tem horários ocupados</span>
        <span className="inline-flex items-center gap-1"><i className="grid h-3.5 w-3.5 place-items-center rounded-full bg-rose-500 text-[9px] font-bold not-italic text-white">?</i>toque no ? para ver os horários livres</span>
        {comDomingo && <span className="inline-flex items-center gap-1"><i className="grid h-3.5 w-3.5 place-items-center rounded-full bg-ouro text-[9px] font-bold not-italic text-white">?</i>domingo liberado</span>}
      </p>
    </div>
  );
}

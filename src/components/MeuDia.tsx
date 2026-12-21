import { addDays, dateOfInstant, fmtTimeBR, todayBR, weekdayOf } from '@/lib/time';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** Calendário do mês da cliente: só o dia dela aparece em destaque; os demais ficam em cinza (sem mostrar outras clientes). */
export default function MeuDia({ start, end, cancelado, titulo = 'Seu dia', className = '' }: { start: string; end: string; cancelado: boolean; titulo?: string; className?: string }) {
  const dia = dateOfInstant(start), mes = dia.slice(0, 7), hoje = todayBR();
  const ultimo = addDays(`${+mes.slice(0, 4) + (+mes.slice(5) === 12 ? 1 : 0)}-${String(+mes.slice(5) === 12 ? 1 : +mes.slice(5) + 1).padStart(2, '0')}-01`, -1);
  const comDomingo = weekdayOf(dia) === 0; // a coluna de domingo só aparece se o dia dela for um domingo
  const nomes = comDomingo ? ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] : ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const dias: string[] = [];
  for (let d = `${mes}-01`; d <= ultimo; d = addDays(d, 1)) if (comDomingo || weekdayOf(d) !== 0) dias.push(d);
  const vazios = comDomingo ? weekdayOf(dias[0]) : weekdayOf(dias[0]) - 1;
  const faltam = Math.round((new Date(`${dia}T12:00:00Z`).getTime() - new Date(`${hoje}T12:00:00Z`).getTime()) / 86400000);
  return (
    <section className={`animate-fadeUp rounded-3xl border border-white/70 bg-white/85 p-4 shadow-glass backdrop-blur-sm ${className}`}>
      <div className="mb-3 flex items-end justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-[.2em] text-nude-700">{titulo}</p>
          <h2 className="font-display text-2xl font-semibold text-rose-600">{MESES[+mes.slice(5) - 1]} de {mes.slice(0, 4)}</h2>
        </div>
        {!cancelado && faltam >= 0 && <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700">{faltam === 0 ? 'é hoje! ✨' : faltam === 1 ? 'é amanhã ✨' : `faltam ${faltam} dias`}</span>}
      </div>
      <div className={`grid ${comDomingo ? 'grid-cols-7' : 'grid-cols-6'} gap-1.5 text-center`}>
        {nomes.map((n) => <div key={n} className="pb-1 text-[11px] font-medium uppercase tracking-widest text-nude-700/70">{n}</div>)}
        {Array.from({ length: vazios }, (_, i) => <div key={`v${i}`} />)}
        {dias.map((d) => d === dia ? (
          <div key={d} className="relative">
            <div className={`mx-auto grid aspect-square w-full max-w-[52px] place-items-center rounded-2xl text-base font-bold text-white shadow-lift ${cancelado ? 'bg-nude-700/50 line-through' : 'animate-pulseRing bg-gradient-to-br from-rose-500 to-rose-700'}`}>{+d.slice(8)}</div>
            {!cancelado && <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-ouro text-[10px] text-white ring-2 ring-white">♥</span>}
          </div>
        ) : (
          <div key={d} className="mx-auto grid aspect-square w-full max-w-[52px] place-items-center rounded-2xl bg-nude-700/5 text-sm text-nude-700/35">{+d.slice(8)}</div>
        ))}
      </div>
      <p className="mt-3 rounded-2xl bg-rose-50 px-3 py-2 text-center text-sm text-nude-900">
        {cancelado ? 'Este horário foi cancelado.' : <><b>{DIAS[weekdayOf(dia)]}, {+dia.slice(8)} de {MESES[+mes.slice(5) - 1].toLowerCase()}</b> · das <b>{fmtTimeBR(start)}</b> às <b>{fmtTimeBR(end)}</b></>}
      </p>
    </section>
  );
}


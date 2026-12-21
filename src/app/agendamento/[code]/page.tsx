'use client';
import { use, useEffect, useState } from 'react';
import { api, Btn, Card, Field, inputCls, METHOD_LABEL, Msg, STATUS_LABEL, useApi } from '@/lib/client';
import { addDays, brl, dateOfInstant, fmtDateBR, fmtTimeBR, todayBR, weekdayOf } from '@/lib/time';

type Pay = { id: string; provider: string; method: string; kind: string; status: string; amount_cents: number; pix_qr_code: string | null; pix_qr_base64: string | null; expires_at: string | null };
type B = { code: string; name: string; service_name: string; start_at: string; end_at: string; status: string; total_cents: number; deposit_cents: number; paid_cents: number; balance_cents: number; hold_expires_at: string | null; cancel_reason: string | null; policy: string; contact: string; payments: Pay[] };

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** Calendário do mês da cliente: só o dia dela aparece em destaque; os demais ficam em cinza (sem mostrar outras clientes). */
function MeuDia({ start, end, cancelado }: { start: string; end: string; cancelado: boolean }) {
  const dia = dateOfInstant(start), mes = dia.slice(0, 7), hoje = todayBR();
  const ultimo = addDays(`${+mes.slice(0, 4) + (+mes.slice(5) === 12 ? 1 : 0)}-${String(+mes.slice(5) === 12 ? 1 : +mes.slice(5) + 1).padStart(2, '0')}-01`, -1);
  const comDomingo = weekdayOf(dia) === 0; // a coluna de domingo só aparece se o dia dela for um domingo
  const nomes = comDomingo ? ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] : ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const dias: string[] = [];
  for (let d = `${mes}-01`; d <= ultimo; d = addDays(d, 1)) if (comDomingo || weekdayOf(d) !== 0) dias.push(d);
  const vazios = comDomingo ? weekdayOf(dias[0]) : weekdayOf(dias[0]) - 1;
  const faltam = Math.round((new Date(`${dia}T12:00:00Z`).getTime() - new Date(`${hoje}T12:00:00Z`).getTime()) / 86400000);
  return (
    <section className="animate-fadeUp rounded-3xl border border-white/70 bg-white/85 p-4 shadow-glass backdrop-blur-sm [animation-delay:200ms]">
      <div className="mb-3 flex items-end justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-[.2em] text-nude-700">Seu dia</p>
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

export default function Booking({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [poll, setPoll] = useState(0);
  const { data: b, error } = useApi<B>(`/api/bookings/${code}`, [poll]);
  const [pix, setPix] = useState<{ qr: string; qrBase64: string; expires_at: string; manual?: boolean; holder?: string } | null>(null);
  const [payFull, setPayFull] = useState(false);
  const [msg, setMsg] = useState(''), [ok, setOk] = useState(''), [busy, setBusy] = useState(false);
  const [cancel, setCancel] = useState(false), [c, setC] = useState({ last4: '', reason: '' });
  const [now, setNow] = useState(Date.now());
  const { data: pub } = useApi<{ payment_methods: { pix: boolean; card: boolean } }>('/api/services');

  // atualiza o status enquanto aguarda pagamento (confirmação automática vem do webhook/consulta ao provedor)
  useEffect(() => {
    if (b?.status !== 'aguardando_pagamento' && b?.status !== 'aguardando_confirmacao') return;
    const t = setInterval(() => { setPoll((x) => x + 1); setNow(Date.now()); }, 5000);
    return () => clearInterval(t);
  }, [b?.status]);

  const activePix = pix ?? (() => { const p = b?.payments.find((x) => x.method === 'pix' && x.status === 'pendente' && x.pix_qr_code); return p ? { qr: p.pix_qr_code!, qrBase64: p.pix_qr_base64!, expires_at: p.expires_at!, manual: p.provider === 'manual' } : null; })();
  const manualPending = !!b?.payments.some((x) => x.provider === 'manual' && x.status === 'pendente');

  async function run(fn: () => Promise<void>) { setBusy(true); setMsg(''); try { await fn(); } catch (e) { setMsg((e as Error).message); } setBusy(false); }
  const doPix = () => run(async () => { setPix(await api(`/api/bookings/${code}/pix`, { method: 'POST', json: { payFull } })); });
  const doPaid = () => run(async () => { await api(`/api/bookings/${code}/paid`, { method: 'POST', json: {} }); setPix(null); setPoll((x) => x + 1); });
  const doCard = () => run(async () => { const r = await api<{ url: string }>(`/api/bookings/${code}/checkout`, { method: 'POST', json: { payFull } }); window.location.href = r.url; });
  const doCancel = () => run(async () => { await api(`/api/bookings/${code}/cancel`, { method: 'POST', json: { phoneLast4: c.last4, reason: c.reason } }); setCancel(false); setOk('Agendamento cancelado.'); setPoll((x) => x + 1); });

  if (error) return <main className="mx-auto max-w-xl p-6"><Msg error={error} /></main>;
  if (!b) return <main className="mx-auto max-w-xl p-6 text-nude-700">Carregando…</main>;
  const awaiting = b.status === 'aguardando_pagamento';
  const remaining = b.hold_expires_at ? Math.max(0, Math.floor((new Date(b.hold_expires_at).getTime() - now) / 1000)) : 0;
  const canCancel = ['aguardando_pagamento', 'aguardando_confirmacao', 'confirmado'].includes(b.status);

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 pb-16 pt-8">
      <div className="animate-fadeUp text-center">
        {b.status === 'confirmado' && (
          <span className="mx-auto mb-3 grid h-20 w-20 animate-pop place-items-center rounded-full bg-gradient-to-br from-rose-600 to-rose-500 text-white shadow-lift">
            <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path className="draw-check animate-draw" d="M5 12.5l4.5 4.5L19 7.500" /></svg>
          </span>
        )}
        <h1 className="text-4xl font-semibold text-rose-600">{b.status === 'confirmado' ? 'Agendamento confirmado' : b.status === 'cancelado' ? 'Agendamento cancelado' : 'Seu agendamento'}</h1>
        <div className="gold-line mx-auto mt-3 w-24" />
      </div>
      <Card className="animate-fadeUp space-y-2 text-sm [animation-delay:120ms]">
        <p className="text-base">Olá, <b>{b.name}</b>.</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <dt className="text-nude-700">Procedimento</dt><dd className="font-medium">{b.service_name}</dd>
          <dt className="text-nude-700">Data</dt><dd className="font-medium">{fmtDateBR(b.start_at)}</dd>
          <dt className="text-nude-700">Horário</dt><dd className="font-medium">{fmtTimeBR(b.start_at)}</dd>
          <dt className="text-nude-700">Código</dt><dd className="font-semibold tracking-[.25em] text-rose-600">{b.code}</dd>
          <dt className="text-nude-700">Status</dt><dd className="font-medium">{STATUS_LABEL[b.status]}</dd>
        </dl>
        <div className="gold-line" />
        <p className="flex justify-between"><span>Total</span><b>{brl(b.total_cents)}</b></p>
        <p className="flex justify-between"><span>Pago</span><b>{brl(b.paid_cents)}</b></p>
        <p className="flex justify-between text-rose-600"><span>Saldo no atendimento</span><b>{brl(b.balance_cents)}</b></p>
        {b.status === 'cancelado' && b.cancel_reason === 'pagamento_expirado' && <p className="text-red-700">O prazo do pagamento expirou e o horário foi liberado. <a className="underline" href="/agendar">Agendar novamente</a>.</p>}
      </Card>

      <MeuDia start={b.start_at} end={b.end_at} cancelado={b.status === 'cancelado'} />

      {awaiting && (
        <Card className="space-y-3">
          <h2 className="text-base font-semibold">Pagamento para garantir o horário</h2>
          {remaining > 0 && <p className="text-sm text-nude-700">Horário reservado por mais {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}.</p>}
          {b.deposit_cents < b.total_cents && (
            <div className="space-y-1 text-sm">
              <label className="flex items-center gap-2"><input type="radio" checked={!payFull} onChange={() => setPayFull(false)} className="h-5 w-5" /> Pagar sinal: {brl(b.deposit_cents)}</label>
              <label className="flex items-center gap-2"><input type="radio" checked={payFull} onChange={() => setPayFull(true)} className="h-5 w-5" /> Pagar valor integral: {brl(b.total_cents)}</label>
            </div>
          )}
          <div className="rounded-xl bg-rose-50 p-3 text-xs">{b.policy}</div>
          {activePix ? (
            <div className="space-y-2 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="QR Code PIX" className="mx-auto h-52 w-52" src={`data:image/png;base64,${activePix.qrBase64}`} />
              <textarea readOnly className={`${inputCls} h-24 py-2 text-xs`} value={activePix.qr} onFocus={(e) => e.currentTarget.select()} />
              <Btn variant="ghost" onClick={() => navigator.clipboard.writeText(activePix.qr).then(() => setOk('Código copiado!'))}>Copiar código PIX</Btn>
              {activePix.manual ? (
                <div className="space-y-2 text-left">
                  <p className="rounded-2xl bg-rose-50 px-3 py-2 text-xs text-nude-700">Abra o app do seu banco, escolha <b>PIX copia e cola</b> (ou leia o QR code) e confirme o valor. O código já traz o valor e o seu código de reserva <b>{b.code}</b>. Depois de pagar, toque no botão abaixo.</p>
                  <Btn onClick={doPaid} disabled={busy} className="w-full">Já fiz o pagamento</Btn>
                  <p className="text-center text-xs text-nude-700">Horário segurado até {fmtTimeBR(activePix.expires_at)}. Quem confirma o recebimento é a profissional, não precisa enviar comprovante.</p>
                </div>
              ) : <p className="text-xs text-nude-700">Válido até {fmtTimeBR(activePix.expires_at)}. A confirmação é automática após o pagamento — não precisa enviar comprovante.</p>}
            </div>
          ) : (
            <div className="space-y-2">
              {pub?.payment_methods.pix && (<>
                <Btn onClick={doPix} disabled={busy} className="w-full">Pagar com PIX</Btn>
              </>)}
              {pub?.payment_methods.card && <Btn variant="ghost" onClick={doCard} disabled={busy} className="w-full">Pagar com cartão (crédito/débito)</Btn>}
            </div>
          )}
          <Msg error={msg} ok={ok} />
          {b.payments.some((p) => p.status === 'recusado') && <p className="text-sm text-red-700">Um pagamento foi recusado. Você pode tentar novamente acima.</p>}
        </Card>
      )}

      {b.status === 'aguardando_confirmacao' && manualPending && (
        <Card className="animate-fadeUp space-y-1 border-ouro/40 text-sm">
          <p className="font-display text-2xl font-semibold text-rose-600">Pagamento informado</p>
          <p className="text-nude-700">Seu horário está <b>reservado</b>. Assim que a profissional conferir o PIX na conta, ele será confirmado. Esta página atualiza sozinha.</p>
          {b.contact && <p className="text-xs text-nude-700">Dúvidas? Fale com a profissional: {b.contact}</p>}
        </Card>
      )}

      {b.payments.length > 0 && (
        <Card><h2 className="mb-2 text-base font-semibold">Pagamentos</h2>
          <ul className="space-y-1 text-sm">{b.payments.map((p) => <li key={p.id}>{METHOD_LABEL[p.method]} · {brl(p.amount_cents)} · {p.status}</li>)}</ul></Card>
      )}

      {b.status !== 'cancelado' && <p className="text-sm text-nude-700">{b.policy}</p>}
      {canCancel && !cancel && <Btn variant="danger" onClick={() => setCancel(true)}>Cancelar agendamento</Btn>}
      {cancel && (
        <Card className="space-y-3">
          <p className="text-sm">Atenção: conforme a política acima, o sinal já pago <b>não é devolvido</b>.</p>
          <Field label="Últimos 4 dígitos do seu WhatsApp"><input inputMode="numeric" maxLength={4} className={inputCls} value={c.last4} onChange={(e) => setC({ ...c, last4: e.target.value })} /></Field>
          <Field label="Motivo"><input className={inputCls} value={c.reason} onChange={(e) => setC({ ...c, reason: e.target.value })} /></Field>
          <Msg error={msg} ok={ok} />
          <div className="flex gap-2"><Btn variant="danger" disabled={busy || c.last4.length !== 4 || c.reason.length < 3} onClick={doCancel}>Confirmar cancelamento</Btn><Btn variant="ghost" onClick={() => setCancel(false)}>Voltar</Btn></div>
        </Card>
      )}
      {ok && !cancel && !awaiting && <Msg ok={ok} />}
    </main>
  );
}

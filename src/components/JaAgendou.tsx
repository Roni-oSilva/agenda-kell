'use client';
import { useState } from 'react';
import Link from 'next/link';
import MeuDia from '@/components/MeuDia';
import { api, Btn, Field, inputCls, Msg, STATUS_LABEL } from '@/lib/client';

type Bk = { code: string; service_name: string; start_at: string; end_at: string; status: string };

/** "Já agendou?" — a cliente confere o dia e a hora do horário dela (só o dela). */
export default function JaAgendou() {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ phone: '', cpf3: '' });
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [res, setRes] = useState<Bk[] | null>(null);

  async function buscar(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try { setRes((await api<{ bookings: Bk[] }>('/api/bookings/consulta', { method: 'POST', json: f })).bookings); }
    catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }

  return (
    <section className="mb-7 animate-fadeUp [animation-delay:80ms]">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)}
          className="group mx-auto flex items-center gap-3 rounded-full border border-rose-200 bg-white/80 py-2 pl-2 pr-5 text-left shadow-glass backdrop-blur-sm transition hover:-translate-y-0.5 hover:border-rose-400">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-white">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M9 15l2 2 4-4" /></svg>
          </span>
          <span><b className="block text-sm text-rose-700">Já agendou?</b><span className="text-xs text-nude-700">Toque aqui para ver o seu dia e horário</span></span>
        </button>
      ) : (
        <div className="animate-pop rounded-3xl border border-white/70 bg-white/85 p-5 shadow-glass backdrop-blur-sm">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-3xl font-semibold text-rose-600">Já agendou?</h2>
              <p className="text-sm text-nude-700">Confira o dia e o horário que você marcou.</p>
            </div>
            <button type="button" onClick={() => { setOpen(false); setRes(null); setErr(''); }} aria-label="Fechar" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-nude-700 hover:bg-rose-50">✕</button>
          </div>
          {res === null ? (
            <form onSubmit={buscar} className="space-y-3">
              <Field label="Seu WhatsApp (com DDD)"><input inputMode="tel" autoComplete="tel" placeholder="(94) 99999-9999" className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
              <Field label="3 primeiros números do seu CPF"><input inputMode="numeric" maxLength={3} placeholder="123" className={inputCls} value={f.cpf3} onChange={(e) => setF({ ...f, cpf3: e.target.value.replace(/\D/g, '') })} /></Field>
              <p className="text-xs text-nude-700">Use o mesmo WhatsApp e CPF que você colocou ao agendar. Só você vê o seu horário.</p>
              <Msg error={err} />
              <Btn type="submit" disabled={busy || f.phone.replace(/\D/g, '').length < 10 || f.cpf3.length !== 3} className="w-full">{busy ? 'Procurando…' : 'Ver meu horário'}</Btn>
            </form>
          ) : res.length === 0 ? (
            <div className="space-y-3 text-center">
              <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-nude-900">Não encontramos nenhum horário marcado com esses dados. Confira o WhatsApp e o CPF ou agende logo abaixo. ♡</p>
              <Btn variant="ghost" onClick={() => setRes(null)}>Tentar de novo</Btn>
            </div>
          ) : (
            <div className="space-y-4">
              {res.map((b, i) => (
                <div key={b.code} className="space-y-2">
                  <MeuDia start={b.start_at} end={b.end_at} cancelado={false} titulo={res.length > 1 ? `Horário ${i + 1} · ${b.service_name}` : b.service_name} />
                  <div className="flex items-center justify-between px-1 text-sm">
                    <span className="text-nude-700">{STATUS_LABEL[b.status] ?? b.status}</span>
                    <Link href={`/agendamento/${b.code}`} className="font-semibold text-rose-600 underline-offset-4 hover:underline">Ver detalhes →</Link>
                  </div>
                </div>
              ))}
              <Btn variant="ghost" className="w-full" onClick={() => { setOpen(false); setRes(null); }}>Fechar</Btn>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

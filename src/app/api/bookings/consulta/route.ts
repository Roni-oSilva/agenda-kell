import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { db, handle, HttpError } from '@/lib/server';
import { normalizePhone } from '@/lib/time';

export const dynamic = 'force-dynamic';

// "Já agendou?": a cliente vê os próprios horários informando o WhatsApp + os 3 primeiros dígitos do CPF.
const Body = z.object({ phone: z.string().min(10).max(20), cpf3: z.string().regex(/^\d{3}$/, 'Informe os 3 primeiros dígitos do CPF') });

// limite simples contra tentativas repetidas (por IP, por instância)
const hits = new Map<string, { n: number; t: number }>();
function limit(ip: string) {
  const now = Date.now(), h = hits.get(ip);
  if (!h || now - h.t > 10 * 60_000) { hits.set(ip, { n: 1, t: now }); return; }
  if (++h.n > 10) throw new HttpError(429, 'Muitas tentativas. Tente de novo em alguns minutos.');
}

export const POST = handle(async (req: NextRequest) => {
  limit(req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'x');
  const { phone, cpf3 } = Body.parse(await req.json());
  const e164 = normalizePhone(phone);
  const nada = NextResponse.json({ bookings: [] });
  if (!e164) return nada;
  await db().rpc('expire_holds');
  const { data: c } = await db().from('customers').select('id,cpf').eq('phone_e164', e164).maybeSingle();
  if (!c || !c.cpf || String(c.cpf).slice(0, 3) !== cpf3) return nada; // mesma resposta: não revela se o número existe
  const desde = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { data: bs } = await db().from('bookings').select('public_code,service_name,start_at,end_at,status')
    .eq('customer_id', c.id).gte('start_at', desde).not('status', 'in', '(cancelado,nao_compareceu,concluido)')
    .order('start_at').limit(10);
  return NextResponse.json({ bookings: (bs ?? []).map((b) => ({ code: b.public_code, service_name: b.service_name, start_at: b.start_at, end_at: b.end_at, status: b.status })) });
});

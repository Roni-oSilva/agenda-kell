import { beforeEach, describe, expect, it, vi } from 'vitest';

// Banco falso: guarda o que seria gravado em cada tabela.
const inserted: Record<string, Record<string, unknown>[]> = {};
const service = { id: 'svc', name: 'Molde F1', price_cents: 10000, duration_min: 120, active: true, deposit_mode: 'fixed', deposit_value: 3000, deposit_required: true, return_days: null };
const settings = { booking: { hold_minutes: 15, auto_accept: false }, sundays: { open: [{ date: '2026-12-27', open_time: '08:00', close_time: '14:00' }], fee_cents: 3000 }, pix_manual: { enabled: false }, payment_methods: {} };

function table(name: string) {
  const q: Record<string, unknown> = {};
  const chain = () => q;
  Object.assign(q, {
    select: chain, eq: chain, update: chain,
    maybeSingle: async () => ({ data: name === 'services' ? service : null, error: null }),
    insert: (row: Record<string, unknown>) => {
      (inserted[name] ??= []).push(row);
      return { select: () => ({ single: async () => ({ data: { id: 'novo', ...row }, error: null }) }) };
    },
  });
  return q;
}

vi.mock('server-only', () => ({}));
vi.mock('./notify', () => ({ queueConfirmation: vi.fn(async () => undefined) }));
vi.mock('./server', () => ({
  db: () => ({ from: (t: string) => table(t), rpc: async () => ({ error: null }) }),
  getSettings: async () => settings,
  isOpenSunday: async (d: string) => settings.sundays.open.some((x) => x.date === d),
  slotsFor: async () => ({ slots: ['13:00'] }),
  audit: async () => undefined,
  HttpError: class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } },
}));

const { createBooking } = await import('./booking');

describe('createBooking', () => {
  beforeEach(() => { for (const k of Object.keys(inserted)) delete inserted[k]; });

  it('grava início e fim do atendimento (agendamento manual do painel)', async () => {
    await createBooking({ serviceId: 'svc', date: '2026-12-21', time: '13:00', name: 'Marinês', phone: '94 99166-4012', consent: false, policyAccepted: true, actor: 'admin' });
    const b = inserted.bookings[0];
    expect(b.start_at).toBe('2026-12-21T16:00:00.000Z'); // 13:00 em Marabá (UTC-3)
    expect(b.end_at).toBe('2026-12-21T18:00:00.000Z'); // + 120 min
    expect(b.total_cents).toBe(10000);
    expect(b.status).toBe('confirmado');
  });

  it('domingo liberado soma a taxa ao total e mantém início e fim', async () => {
    await createBooking({ serviceId: 'svc', date: '2026-12-27', time: '09:00', name: 'Ana', phone: '94 99999-0000', consent: false, policyAccepted: true, actor: 'admin' });
    const b = inserted.bookings[0];
    expect(b.start_at).toBe('2026-12-27T12:00:00.000Z');
    expect(b.end_at).toBe('2026-12-27T14:00:00.000Z');
    expect(b.total_cents).toBe(13000);
    expect(b.deposit_cents).toBe(3000); // o sinal não muda com a taxa
  });

  it('domingo não liberado é recusado', async () => {
    await expect(createBooking({ serviceId: 'svc', date: '2026-12-20', time: '09:00', name: 'Ana', phone: '94 99999-0000', consent: false, policyAccepted: true, actor: 'admin' })).rejects.toThrow('domingo');
  });
});

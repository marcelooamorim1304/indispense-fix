// Cliente da API Indispense Pay (/api/pay/v1).
// Se o servidor não responder (ex.: site aberto sem o backend), o mesmo núcleo
// roda no navegador para a demonstração nunca travar.
import {
  type Charge, type CreateChargeInput, type WebhookEvent, type BalanceSummary, type SettlementStatus,
  PUBLISHABLE_KEY, GatewayError, createCharge, refreshCharge, confirm3DS, markPaid, summarize, newId,
} from './gateway-core';

const BASE = '/api/pay/v1';

export type PayResult = { ok: true; charge: Charge } | { ok: false; message: string; code?: string; charge?: Charge };

let mode: 'server' | 'local' = 'server';
export const getPayMode = () => mode;

class Offline extends Error {}

const request = async (method: string, path: string, body?: unknown, idempotencyKey?: string, keepalive = false) => {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      keepalive,
      headers: {
        Authorization: `Bearer ${PUBLISHABLE_KEY}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Offline();
  }
  const type = res.headers.get('content-type') || '';
  // sem backend, o servidor estático devolve o index.html
  if (!type.includes('application/json') || res.status === 502 || res.status === 503) throw new Offline();
  mode = 'server';
  return { status: res.status, json: await res.json() };
};

// ------------------------- contingência no navegador -------------------------
const local = new Map<string, Charge>();
const localGet = (id: string) => {
  const c = local.get(id);
  if (!c) throw new GatewayError(404, 'invalid_request_error', 'not_found', 'Cobrança não encontrada.');
  const next = refreshCharge(c);
  local.set(id, next);
  return next;
};

const toResult = (status: number, json: any): PayResult => {
  if (status < 300) return { ok: true, charge: json as Charge };
  return { ok: false, message: json?.error?.message ?? 'Não foi possível processar o pagamento.', code: json?.error?.code, charge: json?.charge };
};

const fromLocal = (fn: () => Charge): PayResult => {
  mode = 'local';
  try {
    const c = fn();
    if (c.status === 'failed') return { ok: false, message: c.failure?.message ?? 'Pagamento recusado.', code: c.failure?.code, charge: c };
    return { ok: true, charge: c };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Erro ao processar.', code: e instanceof GatewayError ? e.code : undefined };
  }
};

// ---------------------------------- API ------------------------------------
export const payClient = {
  async createCharge(input: CreateChargeInput, idempotencyKey = newId('idem')): Promise<PayResult> {
    try {
      const r = await request('POST', '/charges', input, idempotencyKey);
      return toResult(r.status, r.json);
    } catch (e) {
      if (!(e instanceof Offline)) throw e;
      return fromLocal(() => { const c = createCharge(input); local.set(c.id, c); return c; });
    }
  },

  async getCharge(id: string): Promise<PayResult> {
    if (local.has(id)) return fromLocal(() => localGet(id));
    try {
      const r = await request('GET', `/charges/${encodeURIComponent(id)}`);
      return toResult(r.status, r.json);
    } catch (e) {
      if (!(e instanceof Offline)) throw e;
      return { ok: false, message: 'Sem conexão com o gateway. Tentando novamente…', code: 'offline' };
    }
  },

  async confirm3DS(id: string, code: string): Promise<PayResult> {
    if (local.has(id)) return fromLocal(() => { const c = confirm3DS(localGet(id), code); local.set(id, c); return c; });
    try {
      const r = await request('POST', `/charges/${encodeURIComponent(id)}/3ds`, { code });
      return toResult(r.status, r.json);
    } catch {
      return { ok: false, message: 'Sem conexão com o gateway. Tente novamente.', code: 'offline' };
    }
  },

  /** Demo: o "banco" confirma o Pix na hora */
  async simulatePix(id: string): Promise<PayResult> {
    if (local.has(id)) return fromLocal(() => { const c = localGet(id); const n = c.status === 'pending' ? markPaid(c) : c; local.set(id, n); return n; });
    try {
      const r = await request('POST', `/charges/${encodeURIComponent(id)}/simulate`);
      return toResult(r.status, r.json);
    } catch {
      return { ok: false, message: 'Sem conexão com o gateway.', code: 'offline' };
    }
  },

  /** Os próximos métodos são "melhor esforço": falhas não atrapalham a tela */
  async attachReference(id: string, reference: string) {
    if (local.has(id)) { local.set(id, { ...local.get(id)!, reference }); return; }
    try { await request('POST', `/charges/${encodeURIComponent(id)}/reference`, { reference }); } catch { /* ignora */ }
  },

  async settle(id: string, body: { status: SettlementStatus; providerNet?: number; refunded?: number }) {
    if (local.has(id)) {
      const c = local.get(id)!;
      local.set(id, { ...c, settlement: { ...c.settlement, ...body, updatedAt: new Date().toISOString() } });
      return;
    }
    try { await request('POST', `/charges/${encodeURIComponent(id)}/settlement`, body); } catch { /* ignora */ }
  },

  async listCharges(limit = 50): Promise<Charge[]> {
    try {
      const r = await request('GET', `/charges?limit=${limit}`);
      return r.status < 300 ? r.json.data : [];
    } catch {
      mode = 'local';
      return [...local.values()].map(c => refreshCharge(c)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  },

  async listEvents(limit = 50): Promise<WebhookEvent[]> {
    try {
      const r = await request('GET', `/events?limit=${limit}`);
      return r.status < 300 ? r.json.data : [];
    } catch {
      mode = 'local';
      return [];
    }
  },

  async balance(): Promise<BalanceSummary> {
    try {
      const r = await request('GET', '/balance');
      if (r.status < 300) return r.json;
    } catch {
      mode = 'local';
    }
    return summarize([...local.values()]);
  },

  async resetLedger() {
    local.clear();
    try { await request('DELETE', '/ledger', undefined, undefined, true); } catch { /* ignora */ }
  },
};

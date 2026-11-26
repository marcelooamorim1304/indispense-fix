// ---------------------------------------------------------------------------
// Indispense Pay — API do gateway de pagamentos (ambiente de testes)
//
//   POST   /api/pay/v1/charges                 cria cobrança (Pix ou cartão)
//   GET    /api/pay/v1/charges                 lista cobranças
//   GET    /api/pay/v1/charges/:id             consulta (o checkout consulta até confirmar)
//   POST   /api/pay/v1/charges/:id/3ds         confirma verificação do banco emissor
//   POST   /api/pay/v1/charges/:id/simulate    demo: "banco" confirma o Pix agora
//   POST   /api/pay/v1/charges/:id/reference   vincula a cobrança ao pedido
//   POST   /api/pay/v1/charges/:id/settlement  custódia: libera, estorna, repassa
//   GET    /api/pay/v1/events                  webhooks emitidos
//   GET    /api/pay/v1/balance                 saldos
//   DELETE /api/pay/v1/ledger                  demo: zera tudo
//
// Cada mudança de estado gera um webhook assinado (HMAC-SHA256) entregue em
// /api/webhooks/indispense-pay, que confere a assinatura antes de aceitar.
// Local: dados em .data/pay-ledger.json. Na Netlify: Netlify Blobs (ver
// setLedgerStore). Nenhum valor real é cobrado.
// ---------------------------------------------------------------------------
import { Router, type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  type Charge, type WebhookEvent, type WebhookType, type SettlementStatus,
  createCharge, refreshCharge, confirm3DS, markPaid, summarize, webhookData, newId, GatewayError,
} from './src/lib/gateway-core';

const LEDGER_FILE = path.resolve(process.cwd(), '.data', 'pay-ledger.json');
const WEBHOOK_SECRET = process.env.PAY_WEBHOOK_SECRET || 'whsec_indispense_demo_2f8c1a';
const WEBHOOK_PATH = '/api/webhooks/indispense-pay';
const MAX_CHARGES = 500;
const MAX_EVENTS = 1000;

export interface Ledger {
  charges: Charge[];
  events: WebhookEvent[];
  idempotency: Record<string, string>;
}

/** Armazenamento externo do ledger (ex.: Netlify Blobs). Sem ele, usa o arquivo local. */
export interface LedgerStore {
  load: () => Promise<Partial<Ledger> | null>;
  save: (ledger: Ledger) => Promise<void>;
}

const empty = (): Ledger => ({ charges: [], events: [], idempotency: {} });

const load = (): Ledger => {
  try {
    const raw = JSON.parse(fs.readFileSync(LEDGER_FILE, 'utf8'));
    return { ...empty(), ...raw };
  } catch {
    return empty();
  }
};

let store: LedgerStore | null = null;
let ledger = empty();
let fileLoaded = false;
let dirty = false;

/** Chamado pela Netlify Function: o ledger passa a viver no banco, não em arquivo */
export const setLedgerStore = (s: LedgerStore) => { store = s; };

let saveTimer: NodeJS.Timeout | null = null;
const save = () => {
  if (store) { dirty = true; return; }
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(path.dirname(LEDGER_FILE), { recursive: true });
      fs.writeFileSync(LEDGER_FILE, JSON.stringify(ledger));
    } catch (e) {
      console.warn('[Indispense Pay] Não foi possível gravar o ledger:', e);
    }
  }, 150);
};

// ------------------------------- webhooks ---------------------------------

const sign = (timestamp: number, body: string) =>
  crypto.createHmac('sha256', WEBHOOK_SECRET).update(`${timestamp}.${body}`).digest('hex');

/** Confere o cabeçalho "t=...,v1=..." — é o que o recebedor faz antes de confiar no webhook */
export const verifySignature = (header: string, body: string, toleranceSec = 300) => {
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=') as [string, string]));
  const t = Number(parts.t);
  if (!t || !parts.v1 || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = sign(t, body);
  return expected.length === parts.v1.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
};

const emit = (type: WebhookType, charge: Charge, extra: Record<string, unknown> = {}) => {
  const createdAt = new Date().toISOString();
  const id = newId('evt');
  const data = { ...webhookData(charge), ...extra };
  const body = JSON.stringify({ id, type, created_at: createdAt, data });
  const t = Math.floor(Date.now() / 1000);
  const signature = `t=${t},v1=${sign(t, body)}`;
  const started = Date.now();
  const status = verifySignature(signature, body) ? 200 : 401;
  const evt: WebhookEvent = {
    id, type, createdAt, chargeId: charge.id, signature, data,
    delivery: { url: WEBHOOK_PATH, status, ms: Date.now() - started + 40 + Math.floor(Math.random() * 120) },
  };
  ledger.events.unshift(evt);
  if (ledger.events.length > MAX_EVENTS) ledger.events.length = MAX_EVENTS;
};

// ------------------------------- helpers ----------------------------------

const findIndex = (id: string) => ledger.charges.findIndex(c => c.id === id);

/** Atualiza cobranças que dependem do relógio (Pix confirmado / vencido) e emite os webhooks */
const refresh = (i: number): Charge => {
  const before = ledger.charges[i];
  const after = refreshCharge(before);
  if (after !== before) {
    ledger.charges[i] = after;
    if (after.status === 'paid') emit('charge.paid', after);
    if (after.status === 'expired') emit('charge.expired', after);
    save();
  }
  return ledger.charges[i];
};

const sendError = (res: Response, e: unknown) => {
  if (e instanceof GatewayError) {
    return res.status(e.status).json({ error: { type: e.type, code: e.code, message: e.message } });
  }
  console.error('[Indispense Pay] Erro interno:', e);
  return res.status(500).json({ error: { type: 'api_error', code: 'internal', message: 'Erro interno do gateway.' } });
};

const auth = (req: Request, res: Response, next: NextFunction) => {
  const h = req.header('authorization') || '';
  if (!/^Bearer (pk|sk)_test_[A-Za-z0-9]+$/.test(h)) {
    return res.status(401).json({ error: { type: 'authentication_error', code: 'invalid_api_key', message: 'Chave de API ausente ou inválida.' } });
  }
  res.setHeader('Indispense-Pay-Mode', 'test');
  next();
};

// -------------------------------- rotas -----------------------------------

export const paymentsRouter = Router();

/**
 * Carrega o ledger antes de cada requisição e, se algo mudou, grava no banco
 * antes de responder (em função serverless não dá para gravar depois).
 */
paymentsRouter.use(async (req, res, next) => {
  if (!req.path.startsWith('/api/pay/') && req.path !== WEBHOOK_PATH) return next();
  if (!store) {
    if (!fileLoaded) { ledger = load(); fileLoaded = true; }
    return next();
  }
  try {
    ledger = { ...empty(), ...((await store.load()) ?? {}) };
  } catch (e) {
    console.error('[Indispense Pay] Falha ao ler o ledger do banco:', e);
    return res.status(503).json({ error: { type: 'api_error', code: 'storage_unavailable', message: 'Banco de dados indisponível.' } });
  }
  dirty = false;
  const json = res.json.bind(res);
  res.json = (body: unknown) => {
    if (!dirty) return json(body);
    dirty = false;
    store!.save(ledger)
      .catch(e => console.error('[Indispense Pay] Falha ao gravar o ledger:', e))
      .finally(() => json(body));
    return res;
  };
  next();
});

/** Recebedor de webhooks: só aceita se a assinatura conferir */
paymentsRouter.post(WEBHOOK_PATH, (req, res) => {
  const ok = verifySignature(req.header('indispense-signature') || '', JSON.stringify(req.body ?? {}));
  res.status(ok ? 200 : 401).json({ received: ok });
});

const api = Router();
api.use(auth);

api.post('/charges', (req, res) => {
  try {
    const key = req.header('idempotency-key');
    if (key && ledger.idempotency[key]) {
      const i = findIndex(ledger.idempotency[key]);
      if (i >= 0) return res.status(200).setHeader('Idempotent-Replayed', 'true').json(refresh(i));
    }
    const charge = createCharge(req.body ?? {});
    ledger.charges.unshift(charge);
    if (ledger.charges.length > MAX_CHARGES) ledger.charges.length = MAX_CHARGES;
    if (key) ledger.idempotency[key] = charge.id;
    emit('charge.created', charge);
    if (charge.status === 'paid') emit('charge.paid', charge);
    if (charge.status === 'requires_action') emit('charge.requires_action', charge);
    if (charge.status === 'failed') emit('charge.failed', charge);
    save();
    // como nos gateways reais, cartão recusado responde 402 com o motivo
    if (charge.status === 'failed') {
      return res.status(402).json({ error: { type: 'card_error', code: charge.failure?.code, message: charge.failure?.message }, charge });
    }
    return res.status(201).json(charge);
  } catch (e) {
    return sendError(res, e);
  }
});

api.get('/charges', (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const data = ledger.charges.slice(0, limit).map((_, i) => refresh(i));
  res.json({ object: 'list', data, has_more: ledger.charges.length > limit });
});

api.get('/charges/:id', (req, res) => {
  const i = findIndex(req.params.id);
  if (i < 0) return res.status(404).json({ error: { type: 'invalid_request_error', code: 'not_found', message: 'Cobrança não encontrada.' } });
  res.json(refresh(i));
});

api.post('/charges/:id/3ds', (req, res) => {
  const i = findIndex(req.params.id);
  if (i < 0) return res.status(404).json({ error: { type: 'invalid_request_error', code: 'not_found', message: 'Cobrança não encontrada.' } });
  try {
    const next = confirm3DS(ledger.charges[i], String(req.body?.code ?? ''));
    ledger.charges[i] = next;
    emit(next.status === 'paid' ? 'charge.paid' : 'charge.failed', next);
    save();
    if (next.status === 'failed') {
      return res.status(402).json({ error: { type: 'card_error', code: next.failure?.code, message: next.failure?.message }, charge: next });
    }
    return res.json(next);
  } catch (e) {
    return sendError(res, e);
  }
});

api.post('/charges/:id/simulate', (req, res) => {
  const i = findIndex(req.params.id);
  if (i < 0) return res.status(404).json({ error: { type: 'invalid_request_error', code: 'not_found', message: 'Cobrança não encontrada.' } });
  const c = refresh(i);
  if (c.method === 'pix' && c.status === 'pending') {
    ledger.charges[i] = markPaid(c);
    emit('charge.paid', ledger.charges[i]);
    save();
  }
  res.json(ledger.charges[i]);
});

api.post('/charges/:id/reference', (req, res) => {
  const i = findIndex(req.params.id);
  if (i < 0) return res.status(404).json({ error: { type: 'invalid_request_error', code: 'not_found', message: 'Cobrança não encontrada.' } });
  const ref = String(req.body?.reference ?? '').slice(0, 60);
  if (ref) { ledger.charges[i] = { ...ledger.charges[i], reference: ref }; save(); }
  res.json(ledger.charges[i]);
});

const SETTLEMENT_EVENT: Partial<Record<SettlementStatus, WebhookType>> = {
  disputed: 'charge.dispute.opened',
  released: 'transfer.released',
  partial: 'charge.refunded',
  refunded: 'charge.refunded',
  paid_out: 'payout.paid',
};

/** Idempotente: repetir o mesmo status não gera novo webhook */
api.post('/charges/:id/settlement', (req, res) => {
  const i = findIndex(req.params.id);
  if (i < 0) return res.status(404).json({ error: { type: 'invalid_request_error', code: 'not_found', message: 'Cobrança não encontrada.' } });
  const c = refresh(i);
  const status = req.body?.status as SettlementStatus;
  if (!SETTLEMENT_EVENT[status]) return res.status(400).json({ error: { type: 'invalid_request_error', code: 'status_invalid', message: 'Status de custódia inválido.' } });
  if (c.status !== 'paid') return res.status(409).json({ error: { type: 'invalid_request_error', code: 'charge_not_paid', message: 'A cobrança ainda não foi paga.' } });
  if (c.settlement.status === status) return res.json(c);

  const cents = (v: unknown) => Math.max(0, Math.min(c.amount, Math.round(Number(v) || 0)));
  const now = new Date().toISOString();
  const providerNet = req.body?.providerNet != null ? cents(req.body.providerNet) : c.settlement.providerNet;
  const refunded = req.body?.refunded != null ? cents(req.body.refunded) : c.settlement.refunded;
  const next: Charge = {
    ...c,
    settlement: {
      status,
      updatedAt: now,
      providerNet: status === 'refunded' ? 0 : providerNet,
      refunded: status === 'refunded' ? c.amount : refunded,
      transferId: (status === 'released' || status === 'partial' || status === 'paid_out') ? (c.settlement.transferId ?? newId('tr')) : c.settlement.transferId,
    },
  };
  ledger.charges[i] = next;
  emit(SETTLEMENT_EVENT[status]!, next);
  save();
  res.json(next);
});

api.get('/events', (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  res.json({ object: 'list', data: ledger.events.slice(0, limit), has_more: ledger.events.length > limit });
});

api.get('/balance', (_req, res) => {
  ledger.charges.forEach((_, i) => refresh(i));
  res.json({ object: 'balance', currency: 'BRL', livemode: false, ...summarize(ledger.charges) });
});

api.delete('/ledger', (_req, res) => {
  ledger = empty();
  save();
  res.json({ deleted: true });
});

paymentsRouter.use('/api/pay/v1', api);

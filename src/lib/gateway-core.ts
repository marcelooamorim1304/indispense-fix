// ---------------------------------------------------------------------------
// Indispense Pay — núcleo do gateway de pagamentos (ambiente de testes).
//
// Código puro, sem dependências de navegador ou Node: é usado pelo servidor
// (payments.ts → /api/pay/v1) e, se o servidor não responder, pelo próprio
// navegador como contingência. Nenhum valor real é cobrado.
//
// Valores monetários trafegam em CENTAVOS (inteiros), como nos gateways reais.
// ---------------------------------------------------------------------------

export type PayMethod = 'pix' | 'card';
export type CardBrand = 'visa' | 'mastercard' | 'elo' | 'amex' | 'hipercard' | 'unknown';
export type ChargeStatus = 'pending' | 'requires_action' | 'paid' | 'failed' | 'expired';
export type SettlementStatus = 'held' | 'disputed' | 'released' | 'partial' | 'refunded' | 'paid_out';

export interface Charge {
  id: string;
  object: 'charge';
  livemode: false;
  amount: number;
  currency: 'BRL';
  method: PayMethod;
  status: ChargeStatus;
  description: string;
  reference?: string;
  payerName?: string;
  installments: number;
  createdAt: string;
  paidAt?: string;
  failure?: { code: string; message: string };
  pix?: { txid: string; payload: string; expiresAt: string; e2eId?: string; autoPayAt?: string };
  card?: { brand: CardBrand; last4: string; holder: string; authorizationCode?: string; nsu?: string; threeDS: boolean };
  /** Divisão do valor: taxa da plataforma e líquido do prestador (centavos) */
  split: { platformFee: number; providerNet: number };
  /** Situação do dinheiro depois de pago (custódia) */
  settlement: { status: SettlementStatus; updatedAt: string; providerNet?: number; refunded?: number; transferId?: string };
}

export type WebhookType =
  | 'charge.created'
  | 'charge.requires_action'
  | 'charge.paid'
  | 'charge.failed'
  | 'charge.expired'
  | 'charge.dispute.opened'
  | 'transfer.released'
  | 'charge.refunded'
  | 'payout.paid';

export interface WebhookEvent {
  id: string;
  type: WebhookType;
  createdAt: string;
  chargeId: string;
  /** cabeçalho "Indispense-Signature" enviado junto do webhook */
  signature: string;
  delivery: { url: string; status: number; ms: number };
  data: Record<string, unknown>;
}

export interface CardInput {
  number: string;
  holder: string;
  expiry: string; // MM/AA
  cvv: string;
}

export interface CreateChargeInput {
  amount: number; // centavos
  method: PayMethod;
  description: string;
  reference?: string;
  payerName?: string;
  installments?: number;
  card?: CardInput;
  /** só na demo: em quanto tempo o "banco" confirma o Pix */
  autoPayMs?: number;
}

export const PLATFORM_FEE_RATE = 0.12;
export const PIX_EXPIRATION_MS = 15 * 60 * 1000;
/** Demo: em quanto tempo o "banco" confirma o Pix (ajustável em localStorage indispense_pix_auto_ms) */
export const DEFAULT_PIX_AUTO_PAY_MS = 15000;
export const MAX_AMOUNT = 10_000_000; // R$ 100.000,00
export const MAX_INSTALLMENTS = 3;
export const PUBLISHABLE_KEY = 'pk_test_51NdFx9IndispensePayDemo';

export const TEST_CARDS: Array<{ number: string; label: string; result: string }> = [
  { number: '4111 1111 1111 1111', label: 'Visa', result: 'Aprovado' },
  { number: '5555 5555 5555 4444', label: 'Mastercard', result: 'Aprovado' },
  { number: '4000 0000 0000 3220', label: 'Visa', result: 'Pede verificação do banco (3-D Secure)' },
  { number: '4000 0000 0000 9995', label: 'Visa', result: 'Recusado: limite insuficiente' },
  { number: '4000 0000 0000 0002', label: 'Visa', result: 'Recusado pelo emissor' },
];

export const THREE_DS_TEST_CODE = '123456';

// ------------------------------- utilitários -------------------------------

const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const alnum = (n: number, chars = ALNUM) => {
  let s = '';
  for (let i = 0; i < n; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
};
const digits = (n: number) => alnum(n, '0123456789');

export const newId = (prefix: string) => `${prefix}_${alnum(20, 'abcdefghijklmnopqrstuvwxyz0123456789')}`;

export const toCents = (reais: number) => Math.round(reais * 100);
export const fromCents = (cents: number) => Math.round(cents) / 100;

export const splitFor = (amount: number) => {
  const platformFee = Math.round(amount * PLATFORM_FEE_RATE);
  return { platformFee, providerNet: amount - platformFee };
};

/** E2E id do Pix no formato do Banco Central: E + ISPB(8) + AAAAMMDDHHMM + 11 caracteres */
const e2eId = (d = new Date()) => {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
  // ISPB fictício (99999999): não corresponde a nenhuma instituição real
  return `E99999999${stamp}${alnum(11).toLowerCase()}`;
};

// --------------------------------- Pix EMV ---------------------------------

const emv = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

const crc16 = (payload: string) => {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    crc &= 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

/** Pix "copia e cola" no padrão EMV do Banco Central, com CRC16 válido */
export const buildPixPayload = (amountCents: number, txid: string) => {
  const body =
    emv('00', '01') +
    emv('26', emv('00', 'br.gov.bcb.pix') + emv('01', 'pagamentos@indispensefix.com.br')) +
    emv('52', '0000') +
    emv('53', '986') +
    emv('54', fromCents(amountCents).toFixed(2)) +
    emv('58', 'BR') +
    emv('59', 'INDISPENSE FIX') +
    emv('60', 'MARILIA') +
    emv('62', emv('05', txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***'));
  const withCrcId = body + '6304';
  return withCrcId + crc16(withCrcId);
};

// ---------------------------------- Cartão ---------------------------------

export const onlyDigits = (v: string) => v.replace(/\D/g, '');

export const detectBrand = (number: string): CardBrand => {
  const d = onlyDigits(number);
  if (/^(4011(78|79)|43(1274|8935)|45(1416|7393|763(1|2))|50(4175|6699|67[0-7][0-9]|9000)|627780|63(6297|6368)|650(0|4|5)|65(16|50))/.test(d)) return 'elo';
  if (/^(606282|3841)/.test(d)) return 'hipercard';
  if (/^3[47]/.test(d)) return 'amex';
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(d)) return 'mastercard';
  if (/^4/.test(d)) return 'visa';
  return 'unknown';
};

export const BRAND_LABEL: Record<CardBrand, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  elo: 'Elo',
  amex: 'American Express',
  hipercard: 'Hipercard',
  unknown: 'Cartão',
};

const luhnOk = (d: string) => {
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
};

/** Mensagem de erro de preenchimento, ou '' se estiver tudo certo */
export const validateCard = (c: CardInput, now = new Date()): string => {
  const d = onlyDigits(c.number);
  if (d.length < 13) return 'Número do cartão incompleto.';
  if (!luhnOk(d)) return 'Número do cartão inválido. Confira os dígitos.';
  if (c.holder.trim().length < 3) return 'Informe o nome impresso no cartão.';
  const [mm, yy] = c.expiry.split('/');
  const month = Number(mm);
  if (!yy || yy.length !== 2 || !(month >= 1 && month <= 12)) return 'Validade inválida. Use MM/AA.';
  const year = 2000 + Number(yy);
  if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) return 'Este cartão está vencido.';
  const cvvLen = detectBrand(d) === 'amex' ? 4 : 3;
  if (!new RegExp(`^\\d{${cvvLen}}$`).test(c.cvv)) return `CVV deve ter ${cvvLen} dígitos.`;
  return '';
};

const DECLINES: Record<string, { code: string; message: string }> = {
  '4000000000009995': { code: 'insufficient_funds', message: 'Pagamento recusado: limite insuficiente. Tente outro cartão ou pague com Pix.' },
  '4000000000000002': { code: 'card_declined', message: 'O banco emissor recusou o pagamento. Entre em contato com o banco ou use outro cartão.' },
};

// ------------------------------ ciclo da cobrança ---------------------------

export class GatewayError extends Error {
  constructor(public status: number, public type: string, public code: string, message: string) {
    super(message);
  }
}

/** Cria a cobrança. O número do cartão nunca é guardado: só bandeira e 4 últimos dígitos. */
export const createCharge = (input: CreateChargeInput, now = new Date()): Charge => {
  const amount = Math.round(Number(input.amount));
  if (!Number.isFinite(amount) || amount < 100 || amount > MAX_AMOUNT) {
    throw new GatewayError(400, 'invalid_request_error', 'amount_invalid', 'Valor da cobrança inválido.');
  }
  if (input.method !== 'pix' && input.method !== 'card') {
    throw new GatewayError(400, 'invalid_request_error', 'method_invalid', 'Forma de pagamento não suportada.');
  }
  const installments = input.method === 'card'
    ? Math.min(MAX_INSTALLMENTS, Math.max(1, Math.round(Number(input.installments) || 1)))
    : 1;

  const iso = now.toISOString();
  const base: Charge = {
    id: newId('ch'),
    object: 'charge',
    livemode: false,
    amount,
    currency: 'BRL',
    method: input.method,
    status: 'pending',
    description: String(input.description || 'Serviço Indispense Fix').slice(0, 140),
    reference: input.reference ? String(input.reference).slice(0, 60) : undefined,
    payerName: input.payerName ? String(input.payerName).slice(0, 80) : undefined,
    installments,
    createdAt: iso,
    split: splitFor(amount),
    settlement: { status: 'held', updatedAt: iso },
  };

  if (input.method === 'pix') {
    const txid = `IFX${alnum(26)}`;
    const autoMs = Math.min(120000, Math.max(2000, Number(input.autoPayMs) || DEFAULT_PIX_AUTO_PAY_MS));
    return {
      ...base,
      pix: {
        txid,
        payload: buildPixPayload(amount, txid),
        expiresAt: new Date(now.getTime() + PIX_EXPIRATION_MS).toISOString(),
        autoPayAt: new Date(now.getTime() + autoMs).toISOString(),
      },
    };
  }

  // Cartão
  const card = input.card;
  if (!card) throw new GatewayError(400, 'invalid_request_error', 'card_missing', 'Dados do cartão ausentes.');
  const err = validateCard(card, now);
  if (err) throw new GatewayError(400, 'card_error', 'invalid_card', err);

  const d = onlyDigits(card.number);
  const cardInfo = { brand: detectBrand(d), last4: d.slice(-4), holder: card.holder.trim().toUpperCase().slice(0, 40), threeDS: false };

  const decline = DECLINES[d];
  if (decline) return { ...base, status: 'failed', failure: decline, card: cardInfo };

  if (d === '4000000000003220') return { ...base, status: 'requires_action', card: { ...cardInfo, threeDS: true } };

  return markPaid({ ...base, card: cardInfo }, now);
};

export const markPaid = (c: Charge, now = new Date()): Charge => {
  const iso = now.toISOString();
  if (c.method === 'pix') {
    return { ...c, status: 'paid', paidAt: iso, pix: c.pix && { ...c.pix, e2eId: e2eId(now) }, settlement: { status: 'held', updatedAt: iso } };
  }
  return {
    ...c,
    status: 'paid',
    paidAt: iso,
    card: c.card && { ...c.card, authorizationCode: digits(6), nsu: digits(9) },
    settlement: { status: 'held', updatedAt: iso },
  };
};

/** Avança o que depende do relógio: Pix confirmado pelo "banco" na demo, ou vencido */
export const refreshCharge = (c: Charge, now = new Date()): Charge => {
  if (c.method !== 'pix' || c.status !== 'pending' || !c.pix) return c;
  if (c.pix.autoPayAt && now.getTime() >= new Date(c.pix.autoPayAt).getTime()) return markPaid(c, new Date(c.pix.autoPayAt));
  if (now.getTime() >= new Date(c.pix.expiresAt).getTime()) return { ...c, status: 'expired' };
  return c;
};

export const confirm3DS = (c: Charge, code: string, now = new Date()): Charge => {
  if (c.status !== 'requires_action') throw new GatewayError(409, 'invalid_request_error', 'charge_not_pending', 'Esta cobrança não aguarda verificação.');
  if (!/^\d{6}$/.test(code)) throw new GatewayError(400, 'card_error', 'invalid_code', 'Digite os 6 números do código.');
  if (code !== THREE_DS_TEST_CODE) {
    return { ...c, status: 'failed', failure: { code: 'authentication_failed', message: 'Código de verificação incorreto. O pagamento não foi concluído.' } };
  }
  return markPaid(c, now);
};

export interface BalanceSummary {
  held: number;
  released: number;
  refunded: number;
  platformRevenue: number;
  paidCount: number;
  volume: number;
}

export const summarize = (charges: Charge[]): BalanceSummary => {
  const s: BalanceSummary = { held: 0, released: 0, refunded: 0, platformRevenue: 0, paidCount: 0, volume: 0 };
  for (const c of charges) {
    if (c.status !== 'paid') continue;
    s.paidCount += 1;
    s.volume += c.amount;
    const st = c.settlement;
    if (st.status === 'held' || st.status === 'disputed') s.held += c.amount;
    if (st.status === 'released' || st.status === 'paid_out') {
      s.released += st.providerNet ?? c.split.providerNet;
      s.platformRevenue += c.amount - (st.providerNet ?? c.split.providerNet);
    }
    if (st.status === 'partial') {
      s.refunded += st.refunded ?? 0;
      s.released += st.providerNet ?? 0;
      s.platformRevenue += c.amount - (st.refunded ?? 0) - (st.providerNet ?? 0);
    }
    if (st.status === 'refunded') s.refunded += st.refunded ?? c.amount;
  }
  return s;
};

/** Resumo enxuto da cobrança para o corpo do webhook */
export const webhookData = (c: Charge): Record<string, unknown> => ({
  id: c.id,
  object: 'charge',
  amount: c.amount,
  currency: c.currency,
  method: c.method,
  status: c.status,
  reference: c.reference ?? null,
  installments: c.installments,
  paid_at: c.paidAt ?? null,
  ...(c.pix ? { pix: { txid: c.pix.txid, end_to_end_id: c.pix.e2eId ?? null } } : {}),
  ...(c.card ? { card: { brand: c.card.brand, last4: c.card.last4, authorization_code: c.card.authorizationCode ?? null } } : {}),
  ...(c.failure ? { failure_code: c.failure.code } : {}),
  settlement: c.settlement,
});

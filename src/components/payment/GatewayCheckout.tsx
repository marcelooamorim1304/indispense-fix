import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, CreditCard, Copy, Check, Lock, ShieldCheck, AlertCircle, ChevronDown, Smartphone, RotateCcw } from 'lucide-react';
import { payClient } from '../../lib/payClient';
import {
  type Charge, type CardInput, type CardBrand, BRAND_LABEL, TEST_CARDS, THREE_DS_TEST_CODE, MAX_INSTALLMENTS,
  detectBrand, validateCard, onlyDigits, toCents, newId,
} from '../../lib/gateway-core';
import type { GatewayRef } from '../../types';
import { AnimatedCheck } from '../common/motion';

export type CheckoutMethod = 'pix' | 'cartao';

export interface PaidInfo {
  method: CheckoutMethod;
  gateway: GatewayRef;
}

interface GatewayCheckoutProps {
  /** valor em reais */
  amount: number;
  description: string;
  payerName?: string;
  onPaid: (info: PaidInfo) => void;
  /** avisa o pai para travar "Voltar"/"Fechar" enquanto processa */
  onBusyChange?: (busy: boolean) => void;
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Converte a cobrança aprovada no que o pedido guarda */
export const toGatewayRef = (c: Charge): GatewayRef => ({
  chargeId: c.id,
  method: c.method,
  paidAt: c.paidAt ?? new Date().toISOString(),
  installments: c.installments,
  ...(c.pix ? { e2eId: c.pix.e2eId, txid: c.pix.txid } : {}),
  ...(c.card ? { brand: BRAND_LABEL[c.card.brand], last4: c.card.last4, authorizationCode: c.card.authorizationCode, nsu: c.card.nsu } : {}),
});

const pixAutoMs = () => {
  try {
    const v = Number(localStorage.getItem('indispense_pix_auto_ms'));
    return v > 0 ? v : undefined;
  } catch {
    return undefined;
  }
};

export const GatewayCheckout: React.FC<GatewayCheckoutProps> = ({ amount, description, payerName, onPaid, onBusyChange }) => {
  const [method, setMethod] = useState<CheckoutMethod>('pix');
  const [paid, setPaid] = useState<Charge | null>(null);
  const [childBusy, setChildBusy] = useState(false);
  const paidOnce = useRef(false);

  // callbacks do pai mudam a cada render: guardados em ref para não disparar efeitos
  const onPaidRef = useRef(onPaid);
  onPaidRef.current = onPaid;
  const busyRef = useRef(onBusyChange);
  busyRef.current = onBusyChange;

  const busy = !!paid || childBusy;
  useEffect(() => { busyRef.current?.(busy); }, [busy]);
  useEffect(() => () => busyRef.current?.(false), []);

  const finish = (c: Charge) => {
    if (paidOnce.current) return;
    paidOnce.current = true;
    setPaid(c);
    // deixa a confirmação visível por um instante antes de seguir
    window.setTimeout(() => {
      onPaidRef.current({ method: c.method === 'pix' ? 'pix' : 'cartao', gateway: toGatewayRef(c) });
    }, 1400);
  };

  if (paid) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-6 text-center space-y-2 anim-fade" role="status">
        <div className="flex justify-center"><AnimatedCheck size={56} /></div>
        <p className="text-base font-semibold text-ink">Pagamento aprovado</p>
        <p className="text-sm text-muted">
          {paid.method === 'pix'
            ? 'Pix recebido e confirmado pelo banco.'
            : `${BRAND_LABEL[paid.card!.brand]} final ${paid.card!.last4} · autorização ${paid.card!.authorizationCode}`}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-1.5 text-muted">
          <Lock className="w-3.5 h-3.5" /> Pagamento seguro · <span className="font-semibold text-ink-soft">Indispense Pay</span>
        </span>
        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-medium" title="Nenhum valor real é cobrado">
          Ambiente de testes
        </span>
      </div>

      <MethodPicker value={method} onChange={setMethod} />

      {method === 'pix' ? (
        <PixPanel amount={amount} description={description} payerName={payerName} onPaid={finish} />
      ) : (
        <CardPanel amount={amount} description={description} payerName={payerName} onPaid={finish} onBusyChange={setChildBusy} />
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------

const MethodPicker: React.FC<{ value: CheckoutMethod; onChange: (v: CheckoutMethod) => void }> = ({ value, onChange }) => (
  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Forma de pagamento">
    {([
      { id: 'pix', label: 'Pix', hint: 'Aprovação na hora', Icon: QrCode },
      { id: 'cartao', label: 'Cartão de crédito', hint: `Até ${MAX_INSTALLMENTS}x sem juros`, Icon: CreditCard },
    ] as const).map(({ id, label, hint, Icon }) => {
      const active = value === id;
      return (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={active}
          onClick={() => onChange(id)}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            active ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-surface hover:border-line-strong'
          }`}
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Icon className={`w-4 h-4 ${active ? 'text-brand-ink' : 'text-muted'}`} /> {label}
          </span>
          <span className="block text-xs text-muted mt-0.5">{hint}</span>
        </button>
      );
    })}
  </div>
);

// ---------------------------------- Pix ------------------------------------

const PixPanel: React.FC<{ amount: number; description: string; payerName?: string; onPaid: (c: Charge) => void }> = ({ amount, description, payerName, onPaid }) => {
  const [charge, setCharge] = useState<Charge | null>(null);
  const [error, setError] = useState('');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [attempt, setAttempt] = useState(0);
  const idemBase = useRef(newId('idem'));

  // cria a cobrança Pix (a mesma chave de idempotência evita cobrança duplicada)
  useEffect(() => {
    let alive = true;
    setCharge(null);
    setError('');
    setQr('');
    payClient
      .createCharge(
        { amount: toCents(amount), method: 'pix', description, payerName, autoPayMs: pixAutoMs() },
        `${idemBase.current}_${toCents(amount)}_${attempt}`,
      )
      .then(r => {
        if (!alive) return;
        if (r.ok) setCharge(r.charge);
        else setError(r.message);
      })
      .catch(() => alive && setError('Não foi possível gerar o Pix. Tente novamente.'));
    return () => { alive = false; };
  }, [amount, description, payerName, attempt]);

  useEffect(() => {
    if (!charge?.pix) return;
    let alive = true;
    QRCode.toDataURL(charge.pix.payload, { width: 360, margin: 1, color: { dark: '#1F2937', light: '#FFFFFF' } })
      .then(url => alive && setQr(url))
      .catch(() => alive && setQr(''));
    return () => { alive = false; };
  }, [charge?.pix?.payload]);

  // consulta o status até o banco confirmar
  useEffect(() => {
    if (!charge || charge.status !== 'pending') return;
    const t = window.setInterval(async () => {
      setNow(Date.now());
      const r = await payClient.getCharge(charge.id).catch(() => null);
      if (r?.ok && r.charge.status !== 'pending') setCharge(r.charge);
    }, 1500);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearInterval(t); window.clearInterval(tick); };
  }, [charge?.id, charge?.status]);

  useEffect(() => {
    if (charge?.status === 'paid') onPaid(charge);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charge?.status]);

  const copy = async () => {
    if (!charge?.pix) return;
    try {
      await navigator.clipboard.writeText(charge.pix.payload);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = charge.pix.payload;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch { /* ignora */ }
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const regenerate = () => setAttempt(a => a + 1);

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 flex items-start gap-2" role="alert">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
        <div className="flex-1">{error}</div>
        <button type="button" onClick={regenerate} className="text-sm font-semibold underline cursor-pointer">Tentar de novo</button>
      </div>
    );
  }

  const expired = charge?.status === 'expired';
  const left = charge?.pix ? new Date(charge.pix.expiresAt).getTime() - now : 0;
  const mm = String(Math.max(0, Math.floor(left / 60000))).padStart(2, '0');
  const ss = String(Math.max(0, Math.floor((left % 60000) / 1000))).padStart(2, '0');

  return (
    <div className="rounded-xl border border-line p-4 sm:p-5 space-y-4 anim-fade">
      <div className="flex flex-col sm:flex-row gap-4 sm:items-center">
        <div className="w-44 h-44 mx-auto sm:mx-0 shrink-0 rounded-lg border border-line bg-white p-2 flex items-center justify-center relative">
          {qr ? <img src={qr} alt="QR Code Pix" className={`w-full h-full ${expired ? 'opacity-20' : ''}`} /> : <div className="skeleton w-full h-full" />}
          {expired && (
            <button type="button" onClick={regenerate} className="absolute inset-0 m-auto h-9 w-36 rounded-lg bg-ink text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" /> Gerar novo Pix
            </button>
          )}
        </div>
        <ol className="text-sm text-ink-soft space-y-2.5 flex-1 min-w-0">
          {[
            <>Abra o app do seu banco e escolha <strong className="font-semibold text-ink">Pagar com Pix</strong>.</>,
            <>Aponte a câmera para o QR Code ou use o <strong className="font-semibold text-ink">copia e cola</strong>.</>,
            <>Confira o valor de <strong className="font-semibold text-ink whitespace-nowrap">{brl(amount)}</strong> e confirme.</>,
          ].map((text, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="w-5 h-5 mt-px rounded-full bg-subtle text-xs font-semibold flex items-center justify-center shrink-0">{i + 1}</span>
              {/* o texto inteiro num só bloco: o negrito fica em linha, sem virar coluna */}
              <span className="min-w-0 leading-snug">{text}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          readOnly
          value={charge?.pix?.payload ?? 'Gerando código…'}
          aria-label="Código Pix copia e cola"
          onFocus={e => e.currentTarget.select()}
          className="min-w-0 flex-1 text-xs font-mono bg-subtle border border-line rounded-lg px-3 py-2 text-ink-soft"
        />
        <button
          type="button"
          onClick={copy}
          disabled={!charge || expired}
          className={`px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
            copied ? 'bg-emerald-600 text-white' : 'bg-ink text-white hover:bg-ink-soft'
          }`}
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Copiado!' : 'Copiar'}
        </button>
      </div>

      <div className="flex items-center justify-between gap-3 pt-3 border-t border-line text-sm">
        {expired ? (
          <span className="text-rose-600 font-medium">Este Pix expirou.</span>
        ) : (
          <span className="flex items-center gap-2 text-ink-soft" aria-live="polite">
            <span className="relative flex w-2.5 h-2.5">
              <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping" />
              <span className="relative w-2.5 h-2.5 rounded-full bg-emerald-500" />
            </span>
            {charge ? 'Aguardando a confirmação do banco…' : 'Gerando cobrança…'}
          </span>
        )}
        {charge?.pix && !expired && <span className="text-xs text-muted tabular-nums whitespace-nowrap">Expira em {mm}:{ss}</span>}
      </div>

      {charge && charge.status === 'pending' && (
        <div className="flex items-center justify-between gap-3 text-xs text-faint">
          <span className="font-mono truncate" title="Identificador da transação">txid {charge.pix?.txid}</span>
          <button
            type="button"
            onClick={() => payClient.simulatePix(charge.id).then(r => r.ok && setCharge(r.charge))}
            className="underline underline-offset-2 hover:text-ink-soft cursor-pointer whitespace-nowrap"
            title="Somente no ambiente de testes"
          >
            Simular pagamento agora
          </button>
        </div>
      )}
    </div>
  );
};

// --------------------------------- Cartão ----------------------------------

const EMPTY: CardInput = { number: '', holder: '', expiry: '', cvv: '' };

const maskNumber = (v: string) => {
  const d = onlyDigits(v).slice(0, 16);
  return d.replace(/(\d{4})(?=\d)/g, '$1 ');
};
const maskExpiry = (v: string) => {
  const d = onlyDigits(v).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

const BRAND_STYLE: Record<CardBrand, string> = {
  visa: 'bg-[#1A1F71] text-white',
  mastercard: 'bg-[#252525] text-white',
  elo: 'bg-black text-[#FFCB05]',
  amex: 'bg-[#2E77BC] text-white',
  hipercard: 'bg-[#B3131B] text-white',
  unknown: 'bg-subtle text-muted',
};

const STAGES = ['Conectando ao banco emissor…', 'Verificando dados do cartão…', 'Autorizando pagamento…'];

const CardPanel: React.FC<{
  amount: number;
  description: string;
  payerName?: string;
  onPaid: (c: Charge) => void;
  /** precisa ser estável (ex.: um setState) */
  onBusyChange: (busy: boolean) => void;
}> = ({ amount, description, payerName, onPaid, onBusyChange }) => {
  const [card, setCard] = useState<CardInput>(EMPTY);
  const [installments, setInstallments] = useState(1);
  const [error, setError] = useState('');
  const [stage, setStage] = useState(-1);
  const [challenge, setChallenge] = useState<Charge | null>(null);
  const [showTests, setShowTests] = useState(false);

  const brand = detectBrand(card.number);
  const busy = stage >= 0;

  useEffect(() => { onBusyChange(busy || !!challenge); }, [busy, challenge, onBusyChange]);
  useEffect(() => () => onBusyChange(false), [onBusyChange]);

  const set = (patch: Partial<CardInput>) => { setCard(c => ({ ...c, ...patch })); setError(''); };

  const pay = async () => {
    const err = validateCard(card);
    if (err) { setError(err); return; }
    setError('');
    setStage(0);
    const timers = [1, 2].map(i => window.setTimeout(() => setStage(s => (s >= 0 ? i : s)), i * 650));
    const started = Date.now();
    const r = await payClient
      .createCharge({ amount: toCents(amount), method: 'card', description, payerName, installments, card })
      .catch(() => ({ ok: false as const, message: 'Falha de comunicação com o gateway. Tente novamente.' }));
    // tempo mínimo para a autorização não parecer instantânea demais
    await new Promise(res => window.setTimeout(res, Math.max(0, 1800 - (Date.now() - started))));
    timers.forEach(window.clearTimeout);
    setStage(-1);
    if (!r.ok) { setError(r.message); return; }
    if (r.charge.status === 'requires_action') { setChallenge(r.charge); return; }
    onPaid(r.charge);
  };

  if (challenge) {
    return (
      <ThreeDSChallenge
        charge={challenge}
        amount={amount}
        onCancel={() => { setChallenge(null); setError('Verificação cancelada. O pagamento não foi concluído.'); }}
        onDone={r => {
          setChallenge(null);
          if (r.ok) onPaid(r.charge);
          else setError(r.message);
        }}
      />
    );
  }

  const field = 'w-full text-sm bg-surface border border-line rounded-lg px-3 py-2.5 text-ink placeholder:text-faint focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 transition disabled:opacity-60';
  const per = amount / installments;

  return (
    <div className="rounded-xl border border-line p-4 space-y-3 anim-fade">
      <label className="block">
        <span className="text-sm font-medium text-ink-soft">Número do cartão</span>
        <div className="relative mt-1">
          <input
            className={`${field} font-mono pr-24`}
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="0000 0000 0000 0000"
            value={card.number}
            disabled={busy}
            onChange={e => set({ number: maskNumber(e.target.value) })}
          />
          {brand !== 'unknown' && (
            <span className={`absolute right-2 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded text-[11px] font-bold tracking-wide anim-pop ${BRAND_STYLE[brand]}`}>
              {BRAND_LABEL[brand].toUpperCase()}
            </span>
          )}
        </div>
      </label>
      <label className="block">
        <span className="text-sm font-medium text-ink-soft">Nome impresso no cartão</span>
        <input
          className={`${field} mt-1 uppercase`}
          autoComplete="cc-name"
          placeholder="Como está no cartão"
          value={card.holder}
          disabled={busy}
          onChange={e => set({ holder: e.target.value })}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium text-ink-soft">Validade</span>
          <input className={`${field} mt-1 font-mono`} inputMode="numeric" autoComplete="cc-exp" placeholder="MM/AA" value={card.expiry} disabled={busy} onChange={e => set({ expiry: maskExpiry(e.target.value) })} />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-ink-soft">CVV</span>
          <input
            className={`${field} mt-1 font-mono`}
            inputMode="numeric"
            autoComplete="cc-csc"
            type="password"
            placeholder={brand === 'amex' ? '1234' : '123'}
            value={card.cvv}
            disabled={busy}
            onChange={e => set({ cvv: onlyDigits(e.target.value).slice(0, 4) })}
          />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-ink-soft">Parcelas</span>
        <select
          className={`${field} mt-1 cursor-pointer`}
          value={installments}
          disabled={busy}
          onChange={e => setInstallments(Number(e.target.value))}
        >
          {Array.from({ length: MAX_INSTALLMENTS }, (_, i) => i + 1).map(n => (
            <option key={n} value={n}>{n}x de {brl(amount / n)} {n === 1 ? '(à vista)' : 'sem juros'}</option>
          ))}
        </select>
      </label>

      {error && (
        <p className="text-sm text-rose-600 flex items-start gap-1.5" role="alert">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
        </p>
      )}

      <button
        type="button"
        onClick={pay}
        disabled={busy}
        className="w-full px-5 py-3 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-80 active:scale-[0.99] transition"
      >
        {busy ? (
          <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> {STAGES[stage]}</>
        ) : (
          <><Lock className="w-4 h-4" /> Pagar {installments > 1 ? `${installments}x de ${brl(per)}` : brl(amount)}</>
        )}
      </button>

      <div className="pt-1">
        <button type="button" onClick={() => setShowTests(s => !s)} className="text-xs text-faint hover:text-ink-soft flex items-center gap-1 cursor-pointer" aria-expanded={showTests}>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showTests ? 'rotate-180' : ''}`} /> Cartões de teste
        </button>
        {showTests && (
          <ul className="mt-2 rounded-lg border border-line divide-y divide-line text-xs anim-fade">
            {TEST_CARDS.map(t => (
              <li key={t.number}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => { set({ number: t.number, holder: card.holder || 'CARLOS MENDES', expiry: card.expiry || '12/30', cvv: card.cvv || '123' }); setShowTests(false); }}
                  className="w-full px-3 py-2 flex items-center justify-between gap-3 hover:bg-subtle text-left cursor-pointer"
                >
                  <span className="font-mono text-ink-soft">{t.number}</span>
                  <span className="text-muted text-right">{t.result}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

// ------------------------- 3-D Secure (banco emissor) ------------------------

const ThreeDSChallenge: React.FC<{
  charge: Charge;
  amount: number;
  onCancel: () => void;
  onDone: (r: Awaited<ReturnType<typeof payClient.confirm3DS>>) => void;
}> = ({ charge, amount, onCancel, onDone }) => {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) { setError('Digite os 6 números do código.'); return; }
    setBusy(true);
    const r = await payClient.confirm3DS(charge.id, code);
    await new Promise(res => window.setTimeout(res, 700));
    setBusy(false);
    onDone(r);
  };

  return (
    <form onSubmit={submit} className="rounded-xl border border-line overflow-hidden anim-pop">
      <div className="px-4 py-3 bg-subtle border-b border-line flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-ink flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600" /> Verificação do banco emissor</span>
        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${BRAND_STYLE[charge.card?.brand ?? 'unknown']}`}>
          {BRAND_LABEL[charge.card?.brand ?? 'unknown'].toUpperCase()}
        </span>
      </div>
      <div className="p-4 space-y-3">
        <p className="text-sm text-ink-soft">
          Para sua segurança, o banco pediu uma confirmação desta compra de <strong className="text-ink">{brl(amount)}</strong> no cartão final <strong className="text-ink">{charge.card?.last4}</strong>.
        </p>
        <p className="text-sm text-muted flex items-center gap-2"><Smartphone className="w-4 h-4" /> Enviamos um código por SMS para o celular (14) •••••-4821.</p>
        <input
          ref={inputRef}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          disabled={busy}
          onChange={e => { setCode(onlyDigits(e.target.value).slice(0, 6)); setError(''); }}
          placeholder="000000"
          aria-label="Código de verificação"
          className="w-full text-center text-2xl tracking-[0.5em] font-mono bg-surface border border-line rounded-lg px-3 py-3 text-ink focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
        />
        <p className="text-xs text-faint">Ambiente de testes: use o código {THREE_DS_TEST_CODE}.</p>
        {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
      </div>
      <div className="px-4 py-3 border-t border-line flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="px-4 py-2 text-sm font-medium text-muted hover:text-ink rounded-lg cursor-pointer disabled:opacity-50">Cancelar</button>
        <button type="submit" disabled={busy} className="px-5 py-2 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-2 cursor-pointer disabled:opacity-80">
          {busy ? <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Validando…</> : 'Confirmar'}
        </button>
      </div>
    </form>
  );
};

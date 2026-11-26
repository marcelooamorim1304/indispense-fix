import React, { useEffect, useRef, useState } from 'react';
import { Portal } from '../common/Portal';
import { ShieldCheck, Lock, Unlock, AlertTriangle, Clock, FileText, X, Camera, Scale, Wallet, CalendarCheck, Check } from 'lucide-react';
import { useApp, formatBRL } from '../../context/AppContext';
import { ContractJob, EscrowEventType } from '../../types';
import {
  ESCROW_STATUS, ESCROW_EVENT_LABEL, contractorSummary,
  formatCountdown, formatDateTime,
} from '../../lib/escrow';
import { AnimatedCheck, CountUp } from '../common/motion';
import { printReceipt } from '../payment/Receipt';
import { StoredFileChip } from '../common/StoredFileChip';
import { displayFileName } from '../../data/mappers';

// Painéis deste arquivo são do SÍNDICO: nenhuma menção à taxa da plataforma nem ao valor líquido do técnico.

/** Selo do status financeiro */
export const EscrowBadge: React.FC<{ job: ContractJob; short?: boolean }> = ({ job, short }) => {
  const s = ESCROW_STATUS[job.escrowPayment.status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${s.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {short ? s.short : s.label}
    </span>
  );
};

/** Aviso mostrado assim que o pagamento é confirmado */
export const CustodyNotice: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`flex items-start gap-3 rounded-xl bg-sky-50 border border-sky-100 px-4 py-3 ${className}`}>
    <ShieldCheck className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
    <p className="text-sm text-sky-900">
      Seu dinheiro fica protegido com a Indispense Fix e só é liberado ao técnico depois que você aprovar o serviço.
    </p>
  </div>
);

/** Forma de pagamento legível: "Pix", "Visa final 1111 · 3x" */
export const paymentMethodLabel = (job: ContractJob) => {
  const p = job.escrowPayment;
  const g = p.gateway;
  if (g?.method === 'card') return `${g.brand ?? 'Cartão'} final ${g.last4}${g.installments > 1 ? ` · ${g.installments}x` : ''}`;
  return p.method === 'cartao' ? 'Cartão de crédito' : p.method === 'boleto' ? 'Boleto' : 'Pix';
};

/**
 * Resumo do pagamento para o SÍNDICO. Regra de negócio: a taxa da plataforma é descontada
 * do prestador e NÃO aparece aqui — só o que o condomínio paga (e o que voltou, se houve reembolso).
 */
export const MoneyBreakdown: React.FC<{ job: ContractJob }> = ({ job }) => {
  const p = job.escrowPayment;
  const refund = p.refundedAmount ?? 0;
  const paid = p.status !== 'pendente_pagamento';
  return (
    <dl className="text-sm space-y-2">
      <Row label="Valor do serviço" value={formatBRL(p.amount)} />
      {paid && <Row label="Forma de pagamento" value={paymentMethodLabel(job)} />}
      {paid && p.paidAt && <Row label="Pago em" value={formatDateTime(p.paidAt)} />}
      <Row label={paid ? 'Total pago' : 'Total a pagar'} value={formatBRL(p.amount)} strong />
      {refund > 0 && (
        <>
          <Row label="Reembolsado ao condomínio" value={`− ${formatBRL(refund)}`} tone="text-rose-600" />
          <Row label="Valor final do serviço" value={formatBRL(Math.max(0, p.amount - refund))} strong />
        </>
      )}
    </dl>
  );
};

const Row: React.FC<{ label: string; value: React.ReactNode; strong?: boolean; muted?: boolean; tone?: string }> = ({ label, value, strong, muted, tone }) => (
  <div className={`flex justify-between gap-4 ${strong ? 'pt-2 border-t border-line first:pt-0 first:border-0' : ''}`}>
    <dt className={muted ? 'text-muted' : 'text-ink-soft'}>{label}</dt>
    <dd className={`tabular-nums ${strong ? 'font-semibold' : ''} ${tone ?? (muted ? 'text-muted' : 'text-ink')}`}>{value}</dd>
  </div>
);

const EVENT_ICON: Partial<Record<EscrowEventType, React.ElementType>> = {
  pago: Wallet,
  custodia: Lock,
  aguardando_aprovacao: CalendarCheck,
  contestado: AlertTriangle,
  liberado: Unlock,
  liberado_automatico: Unlock,
  reembolso_parcial: Scale,
  reembolso_total: Scale,
  sacado: Check,
};

/** Linha do tempo do dinheiro: Pago → Em custódia → Liberado */
export const MoneyTimeline: React.FC<{ job: ContractJob }> = ({ job }) => {
  const p = job.escrowPayment;
  const events = p.events ?? [];
  const finished = ['liberado_ao_prestador', 'estornado', 'reembolsado_parcial'].includes(p.status);

  // próximos passos ainda não ocorridos
  const upcoming: string[] = [];
  if (p.status === 'pendente_pagamento') upcoming.push('Pagamento', 'Em custódia', 'Liberado ao técnico');
  else if (p.status === 'retido_escrow') upcoming.push(job.status === 'aguardando_vistoria' ? 'Liberado ao técnico (após sua aprovação)' : 'Liberado ao técnico (após o serviço e sua aprovação)');
  else if (p.status === 'em_contestacao') upcoming.push('Decisão da mediação');

  return (
    <ol className="relative space-y-4">
      {events.map((e, i) => {
        const Icon = EVENT_ICON[e.type] ?? Check;
        const warn = e.type === 'contestado';
        const refund = e.type === 'reembolso_parcial' || e.type === 'reembolso_total';
        return (
          <li key={`${e.type}-${i}`} className="flex gap-3 anim-fade">
            <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
              warn ? 'bg-amber-100 text-amber-700' : refund ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-700'
            }`}>
              <Icon className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="text-sm font-medium text-ink">{ESCROW_EVENT_LABEL[e.type]}</p>
              <p className="text-xs text-muted">{formatDateTime(e.at)}{e.note ? ` · ${e.note}` : ''}</p>
            </div>
          </li>
        );
      })}
      {!finished && upcoming.map(u => (
        <li key={u} className="flex gap-3">
          <span className="w-7 h-7 rounded-full border border-dashed border-line-strong shrink-0" />
          <p className="text-sm text-faint pt-1">{u}</p>
        </li>
      ))}
    </ol>
  );
};

/** Bloco completo de pagamento de um pedido */
export const PaymentCard: React.FC<{ job: ContractJob }> = ({ job }) => (
  <section className="bg-surface rounded-2xl border border-line p-5 sm:p-6">
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <h3 className="text-base font-semibold text-ink">Pagamento</h3>
      <EscrowBadge job={job} />
    </div>
    <div className="mt-5 grid md:grid-cols-2 gap-6">
      <MoneyBreakdown job={job} />
      <MoneyTimeline job={job} />
    </div>
    {job.escrowPayment.gateway && (
      <div className="mt-5 pt-4 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted">
        <span className="min-w-0 truncate">
          Transação <span className="font-mono text-ink-soft">{job.escrowPayment.gateway.chargeId}</span> · Indispense Pay
        </span>
        <button
          type="button"
          onClick={() => printReceipt({
            gateway: job.escrowPayment.gateway!,
            amount: job.escrowPayment.amount,
            description: job.title,
            payer: job.condoName,
            orderId: job.id,
            provider: job.providerName,
            status: ESCROW_STATUS[job.escrowPayment.status].label,
          })}
          className="self-start sm:self-auto text-sm font-medium text-brand-ink hover:underline flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <FileText className="w-4 h-4" /> Comprovante
        </button>
      </div>
    )}
  </section>
);

// ---------------------------------------------------------------------------
// Aprovação (síndico) com prazo de 3 dias
// ---------------------------------------------------------------------------
export const ApprovalPanel: React.FC<{ job: ContractJob; onApproved?: () => void }> = ({ job, onApproved }) => {
  const { approveJobAndReleaseEscrow, expireApprovalDeadline } = useApp();
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const deadline = job.approvalDeadline ? new Date(job.approvalDeadline).getTime() : 0;
  const left = deadline - now;

  const approve = () => {
    approveJobAndReleaseEscrow(job.id);
    // o pedido muda para "concluído" na hora; quem mostra a animação é o pai (ReleasedPanel)
    if (onApproved) onApproved();
    else setDone(true);
  };

  if (done) return <ReleasedPanel job={job} />;

  return (
    <div className="p-5 sm:p-6 bg-amber-50/50 space-y-4 anim-fade">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-semibold text-ink">Aguardando sua aprovação</p>
          <p className="text-sm text-ink-soft mt-1">{job.completionNotes || 'O técnico concluiu o serviço.'}</p>
          {!!job.completionProofPhotos?.length && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {job.completionProofPhotos.map(f => (
                <StoredFileChip key={f} file={f} className="bg-surface border-line text-ink-soft" />
              ))}
            </div>
          )}
        </div>
        <div className="shrink-0 rounded-xl bg-surface border border-line px-3.5 py-2.5 text-left sm:text-right">
          <p className="text-xs text-muted flex items-center gap-1 sm:justify-end"><Clock className="w-3.5 h-3.5" /> Liberação automática em</p>
          <p className="text-base font-semibold text-ink tabular-nums">{formatCountdown(left)}</p>
        </div>
      </div>
      <p className="text-sm text-muted">
        Se estiver tudo certo, aprove para liberar o pagamento de {formatBRL(job.escrowPayment.amount)} ao técnico. Se algo não ficou bom, relate o problema e o valor continua retido.
      </p>
      <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2">
        <button
          type="button"
          onClick={() => expireApprovalDeadline(job.id)}
          className="sm:mr-auto text-xs text-faint hover:text-ink-soft underline underline-offset-2 cursor-pointer text-left"
          title="Somente na demonstração"
        >
          Demo: avançar 3 dias
        </button>
        <button type="button" onClick={() => setDisputeOpen(true)} className="px-4 py-2.5 rounded-lg text-sm font-medium text-ink bg-surface border border-line hover:bg-subtle cursor-pointer">
          Relatar problema
        </button>
        <button type="button" onClick={approve} className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer">
          Aprovar e liberar pagamento
        </button>
      </div>
      {disputeOpen && <DisputeModal job={job} onClose={() => setDisputeOpen(false)} />}
    </div>
  );
};

/** Confirmação animada da liberação */
export const ReleasedPanel: React.FC<{ job: ContractJob }> = ({ job }) => (
  <div className="flex items-center gap-4 p-5 sm:p-6 bg-emerald-50/70 anim-fade" role="status">
    <AnimatedCheck size={52} />
    <div>
      <p className="text-base font-semibold text-ink">Pagamento liberado ao técnico</p>
      <p className="text-sm text-muted">Pagamento de {formatBRL(job.escrowPayment.amount)} liberado. Obrigado por aprovar!</p>
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// Relatar problema
// ---------------------------------------------------------------------------
const REASONS = [
  'Serviço incompleto',
  'O problema continua',
  'Serviço malfeito ou com danos',
  'Técnico não compareceu',
  'Valor diferente do combinado',
  'Outro motivo',
];

const DisputeModalInner: React.FC<{ job: ContractJob; onClose: () => void }> = ({ job, onClose }) => {
  const { openDispute } = useApp();
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<string>('');
  const [photoFile, setPhotoFile] = useState<File | undefined>(undefined);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) return setError('Escolha o motivo.');
    if (description.trim().length < 10) return setError('Descreva o problema em pelo menos 10 caracteres.');
    openDispute(job.id, { reason, description: description.trim(), photo: photo || undefined, photoFile });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-gray-900/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4 anim-fade"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="dispute-title" className="bg-surface w-full sm:max-w-md max-h-[90vh] rounded-t-2xl sm:rounded-2xl border border-line shadow-xl overflow-hidden flex flex-col anim-pop">
        <div className="px-6 pt-5 pb-4 border-b border-line flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 id="dispute-title" className="text-lg font-semibold text-ink">Relatar problema</h2>
            <p className="text-sm text-muted truncate">{job.title}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-2 -m-1 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
          <label className="block">
            <span className="text-sm font-medium text-ink-soft">Motivo <span className="text-rose-600">*</span></span>
            <select
              value={reason}
              onChange={e => { setReason(e.target.value); setError(''); }}
              className="mt-1.5 w-full px-3 py-2.5 bg-surface border border-line rounded-lg text-sm text-ink focus:outline-none focus:border-brand cursor-pointer"
            >
              <option value="">Selecione…</option>
              {REASONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-ink-soft">O que aconteceu? <span className="text-rose-600">*</span></span>
            <textarea
              rows={3}
              value={description}
              onChange={e => { setDescription(e.target.value); setError(''); }}
              placeholder="Ex.: o disjuntor voltou a desarmar no mesmo dia."
              className="mt-1.5 w-full px-3 py-2.5 text-sm bg-surface border border-line rounded-lg focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 text-ink placeholder:text-faint"
            />
          </label>
          <div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; setPhoto(f?.name ?? ''); setPhotoFile(f); e.target.value = ''; }} />
            <button type="button" onClick={() => fileRef.current?.click()} className="px-3 py-2 rounded-lg border border-dashed border-line-strong hover:bg-subtle text-sm text-ink-soft flex items-center gap-2 cursor-pointer">
              <Camera className="w-4 h-4 text-muted" /> {photo ? photo : 'Anexar foto (opcional)'}
            </button>
          </div>
          <p className="text-sm text-muted flex items-start gap-2">
            <Lock className="w-4 h-4 mt-0.5 shrink-0" />
            O valor de {formatBRL(job.escrowPayment.amount)} continua retido até a nossa equipe mediar com o técnico.
          </p>
          {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
        </div>
        <div className="shrink-0 px-6 py-4 border-t border-line bg-surface flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2.5 text-sm font-medium text-muted hover:text-ink rounded-lg cursor-pointer">Cancelar</button>
          <button type="submit" className="px-5 py-2.5 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer">Enviar e reter pagamento</button>
        </div>
      </form>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Contestação — visão do SÍNDICO (só acompanha; quem decide é a equipe/admin)
// ---------------------------------------------------------------------------
/** prazo da mediação: +2 dias úteis a partir da abertura */
export const disputeDeadline = (openedAt: string) => {
  const d = new Date(openedAt);
  let added = 0;
  while (added < 2) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) added++;
  }
  return d;
};

export const DisputePanel: React.FC<{ job: ContractJob }> = ({ job }) => {
  const d = job.dispute;
  const deadline = d ? disputeDeadline(d.openedAt) : null;
  return (
    <div className="p-5 sm:p-6 bg-amber-50/50 space-y-4 anim-fade" role="status">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-base font-semibold text-ink">Em contestação – nossa equipe está analisando</p>
          <p className="text-sm text-muted mt-1">
            O pagamento de {formatBRL(job.escrowPayment.amount)} continua retido. Conversamos com você e com o técnico e avisamos a decisão por aqui.
          </p>
        </div>
      </div>
      {d && (
        <dl className="rounded-xl border border-amber-200 bg-surface p-4 grid sm:grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted">Motivo</dt>
          <dd className="text-ink font-medium">{d.reason}</dd>
          <dt className="text-muted">O que você relatou</dt>
          <dd className="text-ink-soft">{d.description}{d.photo && <span className="text-muted"> · foto: {displayFileName(d.photo)}</span>}</dd>
          <dt className="text-muted">Aberta em</dt>
          <dd className="text-ink-soft">{formatDateTime(d.openedAt)}</dd>
          <dt className="text-muted">Prazo da decisão</dt>
          <dd className="text-ink font-medium">
            até {deadline!.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })} (2 dias úteis)
          </dd>
        </dl>
      )}
    </div>
  );
};

/** Resultado da mediação para o síndico (depois que a equipe decide) */
export const DisputeResultNote: React.FC<{ job: ContractJob }> = ({ job }) => {
  const d = job.dispute;
  if (!d?.resolution) return null;
  const text =
    d.resolution === 'liberar' ? 'A equipe considerou o serviço adequado e liberou o pagamento ao técnico.'
      : d.resolution === 'parcial' ? `Acordo: ${formatBRL(d.refundAmount ?? job.escrowPayment.refundedAmount ?? 0)} devolvidos ao condomínio.`
        : `Reembolso total de ${formatBRL(job.escrowPayment.amount)} ao condomínio.`;
  return (
    <div className="p-5 sm:p-6 bg-subtle/60 space-y-1 anim-fade">
      <p className="text-sm font-semibold text-ink flex items-center gap-2"><Scale className="w-4 h-4 text-muted" /> Decisão da mediação</p>
      <p className="text-sm text-ink-soft">{text}</p>
      {d.justification && <p className="text-sm text-muted">“{d.justification}”</p>}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Resumo financeiro do síndico
// ---------------------------------------------------------------------------
export const ContractorFinanceSummary: React.FC<{ jobs: ContractJob[] }> = ({ jobs }) => {
  const s = contractorSummary(jobs);
  const items = [
    { label: 'Em custódia', value: s.held, hint: 'Aguardando serviço ou aprovação', icon: Lock, tone: 'text-sky-600' },
    { label: 'Pago este mês', value: s.paidThisMonth, hint: 'Descontados os reembolsos', icon: Wallet, tone: 'text-ink' },
    { label: 'Em contestação', value: s.disputed, hint: 'Retido até a mediação', icon: AlertTriangle, tone: s.disputed > 0 ? 'text-amber-600' : 'text-muted' },
  ];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-line rounded-2xl overflow-hidden border border-line">
      {items.map(({ label, value, hint, icon: Icon, tone }) => (
        <div key={label} className="bg-surface px-5 py-4">
          <p className="text-sm text-muted flex items-center gap-1.5"><Icon className={`w-4 h-4 ${tone}`} /> {label}</p>
          <p className="text-2xl font-bold text-ink mt-1">
            <CountUp to={value} decimals={2} prefix="R$ " duration={0.8} />
          </p>
          <p className="text-xs text-faint mt-0.5">{hint}</p>
        </div>
      ))}
    </div>
  );
};

/** Sempre renderizado no <body> (ver Portal) */
export const DisputeModal: React.FC<{ job: ContractJob; onClose: () => void }> = (props) => <Portal><DisputeModalInner {...props} /></Portal>;

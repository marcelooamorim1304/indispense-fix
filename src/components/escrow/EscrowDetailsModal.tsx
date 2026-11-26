import React, { useEffect, useState } from 'react';
import { Portal } from '../common/Portal';
import { useApp } from '../../context/AppContext';
import { nextVisit } from '../../lib/schedule';
import { ContractJob } from '../../types';
import { getStatusPedido } from '../../data/status';
import { X, Check, Copy, FlaskConical } from 'lucide-react';

interface EscrowDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: ContractJob;
  /** Chamado após cada ação, com uma mensagem curta para o painel */
  onStatusUpdated?: (message?: string) => void;
}

const formatBRL = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

/**
 * Detalhes do pagamento em garantia de um pedido (visão do administrador).
 * O estado vem sempre do pedido no AppContext — as ações de teste
 * usam as mesmas funções do fluxo real, então tudo fica sincronizado.
 */
const EscrowDetailsModalInner: React.FC<EscrowDetailsModalProps> = ({ isOpen, onClose, job, onStatusUpdated }) => {
  const {
    confirmScheduleAndEscrowPayment,
    startJobExecution,
    submitJobCompletion,
    approveJobAndReleaseEscrow,
    updateJobStatus,
  } = useApp();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !job) return null;

  const pay = job.escrowPayment;
  const isCancelled = job.status === 'cancelado';
  const isPaid = pay.status !== 'pendente_pagamento';
  const isReleased = pay.status === 'liberado_ao_prestador';
  const isHeld = pay.status === 'retido_escrow' && !isCancelled && job.status !== 'concluido';

  // 1 aguardando pagamento · 2 em garantia · 3 serviço em andamento · 4 repassado
  const step = isReleased
    ? 4
    : !isPaid
    ? 1
    : ['em_execucao', 'aguardando_vistoria', 'tecnico_a_caminho'].includes(job.status)
    ? 3
    : 2;

  const pixCode = `00020126580014BR.GOV.BCB.PIX0136escrow-${job.id}5204000053039865406${job.agreedPrice.toFixed(2)}5802BR5915INDISPENSE FIX6009SAO PAULO62070503***6304`;

  // o aviso aparece como toast (o painel do admin cuida disso)
  const notify = (msg: string) => onStatusUpdated?.(msg);

  const actions: Array<{ show: boolean; label: string; tone: 'primary' | 'neutral' | 'danger'; run: () => void }> = [
    {
      show: !isPaid && !isCancelled,
      label: 'Simular pagamento do síndico',
      tone: 'primary',
      run: () => {
        const v = nextVisit(job.scheduledDate, job.scheduledTime);
        confirmScheduleAndEscrowPayment(job.id, v.date, v.time, 'pix');
        notify(`Pagamento do pedido #${job.id} recebido e guardado em garantia.`);
      },
    },
    {
      show: isHeld && ['triagem_indispense', 'solicitado', 'em_negociacao', 'agendado', 'tecnico_a_caminho'].includes(job.status),
      label: 'Simular início do serviço',
      tone: 'neutral',
      run: () => {
        startJobExecution(job.id);
        notify(`Pedido #${job.id}: serviço em execução.`);
      },
    },
    {
      show: isHeld && job.status === 'em_execucao',
      label: 'Simular conclusão pelo técnico',
      tone: 'neutral',
      run: () => {
        submitJobCompletion(job.id, 'Serviço concluído e testado. Relatório e fotos anexados.');
        notify(`Pedido #${job.id}: aguardando validação do síndico.`);
      },
    },
    {
      show: isHeld && job.status === 'aguardando_vistoria',
      label: 'Aprovar e liberar pagamento',
      tone: 'primary',
      run: () => {
        approveJobAndReleaseEscrow(job.id);
        notify(`Pagamento do pedido #${job.id} liberado ao prestador.`);
      },
    },
    {
      show: isHeld,
      label: 'Estornar ao condomínio',
      tone: 'danger',
      run: () => {
        if (!confirm('Cancelar o pedido e devolver o valor ao condomínio?')) return;
        updateJobStatus(job.id, 'cancelado');
        notify(`Pedido #${job.id} cancelado e valor estornado ao condomínio.`);
      },
    },
  ];
  const visibleActions = actions.filter((a) => a.show);

  const steps = [
    { n: 1, label: 'Aguardando pagamento' },
    { n: 2, label: 'Em garantia' },
    { n: 3, label: 'Serviço em andamento' },
    { n: 4, label: 'Repassado ao prestador' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-gray-900/40 backdrop-blur-sm anim-fade"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pagamento em garantia"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl bg-surface rounded-2xl shadow-xl border border-line overflow-hidden flex flex-col max-h-[92vh] anim-pop"
      >
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-ink">Pagamento em garantia · #{job.id}</h2>
            <p className="text-xs text-muted truncate">{job.title}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {getStatusPedido(job, 'admin').key === 'em_contestacao' && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-sm text-amber-900 flex items-start gap-2">
              <span className="font-semibold">Em contestação</span>
              <span>· {job.dispute?.reason}. O valor segue retido; a decisão é tomada na aba <strong>Contestações</strong>.</span>
            </div>
          )}
          {isCancelled ? (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
              Pedido cancelado.{isPaid && !isReleased ? ' O valor foi estornado ao condomínio.' : ''}
            </div>
          ) : (
            <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {steps.map((s) => {
                const done = step > s.n;
                const current = step === s.n;
                return (
                  <li
                    key={s.n}
                    className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                      current
                        ? 'border-brand bg-brand-soft text-ink font-semibold'
                        : done
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-line bg-subtle text-muted'
                    }`}
                  >
                    <span>{s.label}</span>
                    {done && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  </li>
                );
              })}
            </ol>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <dl className="p-4 rounded-xl bg-subtle border border-line space-y-2">
              <div className="flex justify-between gap-3"><dt className="text-muted">Condomínio</dt><dd className="text-ink text-right">{job.condoName}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Prestador</dt><dd className="text-ink text-right">{job.providerName}</dd></div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Forma de pagamento</dt>
                <dd className="text-ink text-right">
                  {pay.gateway?.method === 'card'
                    ? `${pay.gateway.brand ?? 'Cartão'} final ${pay.gateway.last4}${pay.gateway.installments > 1 ? ` · ${pay.gateway.installments}x` : ''}`
                    : pay.method === 'cartao' ? 'Cartão' : pay.method === 'boleto' ? 'Boleto' : 'Pix'}
                </dd>
              </div>
              {pay.gateway?.authorizationCode && (
                <div className="flex justify-between gap-3"><dt className="text-muted">Autorização</dt><dd className="text-ink font-mono text-xs pt-0.5">{pay.gateway.authorizationCode}</dd></div>
              )}
              {pay.gateway?.e2eId && (
                <div className="flex justify-between gap-3"><dt className="text-muted shrink-0">ID Pix (E2E)</dt><dd className="text-ink font-mono text-xs pt-0.5 break-all text-right">{pay.gateway.e2eId}</dd></div>
              )}
            </dl>
            <dl className="p-4 rounded-xl bg-subtle border border-line space-y-2 tabular-nums">
              <div className="flex justify-between gap-3"><dt className="text-muted">Valor pago</dt><dd className="text-ink font-semibold">{formatBRL(pay.amount)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Taxa da plataforma (12%)</dt><dd className="text-ink-soft">- {formatBRL(pay.platformFee)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Repasse ao prestador</dt><dd className="text-ink">{formatBRL(pay.providerNet)}</dd></div>
              <div className="pt-2 border-t border-line text-xs text-muted break-all">
                Custódia: Indispense Pay · {pay.gateway ? 'transação' : 'código'} <span className="font-mono">{pay.escrowCustodyCode}</span>
              </div>
            </dl>
          </div>

          {!isPaid && !isCancelled && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-soft">Pix copia e cola enviado ao síndico</label>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={pixCode}
                  className="flex-1 min-w-0 px-3 py-2 bg-subtle border border-line rounded-lg text-xs font-mono text-ink-soft truncate"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(pixCode).catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="px-3 py-2 bg-surface hover:bg-hover border border-line text-ink-soft rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copiado!' : 'Copiar'}
                </button>
              </div>
            </div>
          )}

          <div className="p-4 rounded-xl border border-dashed border-line-strong space-y-3">
            <p className="text-xs text-muted flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5" />
              Ações de teste (demonstração, sem movimentação real)
            </p>
            {visibleActions.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {visibleActions.map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    onClick={a.run}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      a.tone === 'primary'
                        ? 'bg-brand hover:bg-brand-hover text-white'
                        : a.tone === 'danger'
                        ? 'bg-surface hover:bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-accent hover:bg-accent-hover text-white'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink-soft">
                {isReleased ? `Repasse concluído: ${formatBRL(pay.providerNet)} enviado ao prestador.` : 'Nenhuma ação disponível para este pedido.'}
              </p>
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-line flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-subtle hover:bg-hover border border-line text-ink-soft rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

/** Sempre renderizado no <body> (ver Portal) */
export const EscrowDetailsModal: React.FC<EscrowDetailsModalProps> = (props) => <Portal><EscrowDetailsModalInner {...props} /></Portal>;

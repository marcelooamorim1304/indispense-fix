// Regras do pagamento em custódia (escrow) — tudo simulado.
import { ContractJob, EscrowPayment, EscrowStatus, EscrowEventType } from '../types';

/** Taxa da plataforma sobre o valor pago pelo condomínio */
export const PLATFORM_FEE_RATE = 0.12;

/** Prazo para o síndico aprovar o serviço antes da liberação automática */
export const APPROVAL_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const round2 = (n: number) => Math.round(n * 100) / 100;

export const splitAmount = (amount: number) => {
  const platformFee = round2(amount * PLATFORM_FEE_RATE);
  return { amount, platformFee, providerNet: round2(amount - platformFee) };
};

export const ESCROW_STATUS: Record<EscrowStatus, { label: string; short: string; cls: string; dot: string }> = {
  pendente_pagamento: { label: 'Aguardando pagamento', short: 'Aguardando pagamento', cls: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
  retido_escrow: { label: 'Pago – em custódia', short: 'Em custódia', cls: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  liberado_ao_prestador: { label: 'Liberado ao técnico', short: 'Liberado', cls: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  em_contestacao: { label: 'Em contestação', short: 'Em contestação', cls: 'bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
  estornado: { label: 'Reembolsado', short: 'Reembolsado', cls: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
  reembolsado_parcial: { label: 'Reembolsado (parcial)', short: 'Reembolso parcial', cls: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
};

export const ESCROW_EVENT_LABEL: Record<EscrowEventType, string> = {
  pago: 'Pagamento confirmado',
  custodia: 'Valor guardado em custódia',
  aguardando_aprovacao: 'Técnico concluiu · aguardando sua aprovação',
  contestado: 'Problema relatado · valor retido',
  liberado: 'Liberado ao técnico',
  liberado_automatico: 'Liberado automaticamente (prazo encerrado)',
  reembolso_parcial: 'Reembolso parcial',
  reembolso_total: 'Reembolso total',
  sacado: 'Técnico transferiu para a conta dele',
};

/** Valores "em aberto" contam como custódia: dinheiro pago e ainda retido */
export const isHeld = (s: EscrowStatus) => s === 'retido_escrow' || s === 'em_contestacao';

/** Pedidos antigos (dados de exemplo) ganham split e linha do tempo coerentes */
export const normalizePayment = (p: EscrowPayment, job: Pick<ContractJob, 'createdAt' | 'updatedAt'>): EscrowPayment => {
  const split = splitAmount(p.amount);
  const events = p.events ?? [
    ...(p.paidAt ? [{ type: 'pago' as const, at: p.paidAt }, { type: 'custodia' as const, at: p.paidAt }] : []),
    ...(p.status === 'liberado_ao_prestador' && p.releasedAt ? [{ type: 'liberado' as const, at: p.releasedAt }] : []),
  ];
  return {
    ...p,
    platformFee: split.platformFee,
    providerNet: split.providerNet,
    releasedNet: p.status === 'liberado_ao_prestador' ? (p.releasedNet ?? split.providerNet) : p.releasedNet,
    events,
  };
};

/** Resumo para o síndico */
export const contractorSummary = (jobs: ContractJob[]) => {
  const now = new Date();
  let held = 0, disputed = 0, paidThisMonth = 0;
  for (const j of jobs) {
    const p = j.escrowPayment;
    if (p.status === 'retido_escrow') held += p.amount;
    if (p.status === 'em_contestacao') disputed += p.amount;
    if (p.paidAt) {
      const d = new Date(p.paidAt);
      if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) {
        paidThisMonth += p.amount - (p.refundedAmount ?? 0);
      }
    }
  }
  return { held, disputed, paidThisMonth };
};

/** Carteira do técnico */
export const providerWallet = (jobs: ContractJob[]) => {
  let toReceive = 0, available = 0, received = 0;
  for (const j of jobs) {
    const p = j.escrowPayment;
    if (isHeld(p.status)) toReceive += p.providerNet;
    const released = p.status === 'liberado_ao_prestador' || p.status === 'reembolsado_parcial' ? (p.releasedNet ?? 0) : 0;
    if (released > 0) {
      if (p.withdrawnAt) received += released;
      else available += released;
    }
  }
  return { toReceive: round2(toReceive), available: round2(available), received: round2(received) };
};

/** "2 dias e 23 h", "5 h 12 min", "48 s" */
export const formatCountdown = (ms: number) => {
  if (ms <= 0) return 'encerrado';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} ${d === 1 ? 'dia' : 'dias'} e ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min ${s % 60} s`;
  return `${s} s`;
};

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

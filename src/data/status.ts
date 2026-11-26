// ---------------------------------------------------------------------------
// Status do pedido — UMA função para todas as telas (síndico, técnico, admin).
// Regra principal: pedido contestado é "Em contestação" em qualquer lugar,
// independentemente do status do serviço.
// ---------------------------------------------------------------------------
import type { ContractJob, JobStatus } from '../types';

export type StatusPedido =
  | 'recebido'
  | 'aguardando_confirmacao'
  | 'agendado'
  | 'tecnico_a_caminho'
  | 'em_execucao'
  | 'aguardando_aprovacao'
  | 'em_contestacao'
  | 'concluido'
  | 'cancelado';

export type Publico = 'sindico' | 'prestador' | 'admin';
export type Tom = 'neutral' | 'info' | 'progress' | 'warning' | 'dispute' | 'success' | 'danger';

export interface StatusInfo {
  key: StatusPedido;
  label: string;
  tone: Tom;
  /** pedido ainda em andamento (não concluído nem cancelado) */
  ativo: boolean;
}

const BASE: Record<JobStatus, StatusPedido> = {
  triagem_indispense: 'recebido',
  solicitado: 'recebido',
  em_negociacao: 'aguardando_confirmacao',
  agendado: 'agendado',
  tecnico_a_caminho: 'tecnico_a_caminho',
  em_execucao: 'em_execucao',
  aguardando_vistoria: 'aguardando_aprovacao',
  concluido: 'concluido',
  cancelado: 'cancelado',
};

const LABELS: Record<StatusPedido, Record<Publico, string>> = {
  recebido: { sindico: 'Recebido', prestador: 'Nova solicitação', admin: 'Novo' },
  aguardando_confirmacao: { sindico: 'Aguardando confirmação', prestador: 'Aguardando pagamento', admin: 'Em negociação' },
  agendado: { sindico: 'Agendado', prestador: 'Agendado', admin: 'Agendado' },
  tecnico_a_caminho: { sindico: 'Técnico a caminho', prestador: 'A caminho', admin: 'Técnico a caminho' },
  em_execucao: { sindico: 'Em execução', prestador: 'Em execução', admin: 'Em execução' },
  aguardando_aprovacao: { sindico: 'Aguardando sua aprovação', prestador: 'Aguardando aprovação do síndico', admin: 'Aguardando validação' },
  em_contestacao: { sindico: 'Em contestação', prestador: 'Em contestação', admin: 'Em contestação' },
  concluido: { sindico: 'Concluído', prestador: 'Concluído', admin: 'Concluído' },
  cancelado: { sindico: 'Cancelado', prestador: 'Cancelado', admin: 'Cancelado' },
};

const TONE: Record<StatusPedido, Tom> = {
  recebido: 'neutral',
  aguardando_confirmacao: 'info',
  agendado: 'info',
  tecnico_a_caminho: 'info',
  em_execucao: 'progress',
  aguardando_aprovacao: 'warning',
  em_contestacao: 'dispute',
  concluido: 'success',
  cancelado: 'danger',
};

/** Classes Tailwind do selo de status, por tom */
export const STATUS_TONE_CLASSES: Record<Tom, string> = {
  neutral: 'bg-subtle text-ink-soft border-line',
  info: 'bg-blue-50 text-blue-800 border-blue-200',
  progress: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  dispute: 'bg-amber-50 text-amber-800 border-amber-300 font-semibold',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
};

/** Contestação aberta e ainda sem decisão */
export const isEmContestacao = (job: Pick<ContractJob, 'escrowPayment' | 'dispute'>) =>
  job.escrowPayment.status === 'em_contestacao' || (!!job.dispute && !job.dispute.resolution);

export const getStatusPedido = (job: ContractJob, publico: Publico = 'sindico'): StatusInfo => {
  const key: StatusPedido = isEmContestacao(job) ? 'em_contestacao' : BASE[job.status] ?? 'recebido';
  return {
    key,
    label: LABELS[key][publico],
    tone: TONE[key],
    ativo: key !== 'concluido' && key !== 'cancelado',
  };
};

import React, { useState } from 'react';
import { useApp, formatBRL, formatSchedule } from '../../context/AppContext';
import { ContractJob, JobStatus } from '../../types';
import { CalendarDays, Star, MessageSquare, ChevronRight, ClipboardCheck } from 'lucide-react';
import { ServiceChatModal } from '../chat/ServiceChatModal';
import { ReviewModal } from './ReviewModal';
import { Reveal } from '../common/motion';
import { EscrowBadge, ContractorFinanceSummary } from '../escrow/EscrowPanels';

interface ContractorJobsListProps {
  /** Abre o pedido em "Ordens ativas" (detalhe, aprovação e pagamento) */
  onTrack?: (jobId: string) => void;
}

const IN_PROGRESS: JobStatus[] = ['triagem_indispense', 'solicitado', 'em_negociacao', 'agendado', 'tecnico_a_caminho', 'em_execucao'];

const SERVICE_STATUS: Record<JobStatus, string> = {
  triagem_indispense: 'Recebido',
  solicitado: 'Recebido',
  em_negociacao: 'Aguardando confirmação',
  agendado: 'Agendado',
  tecnico_a_caminho: 'Técnico a caminho',
  em_execucao: 'Em execução',
  aguardando_vistoria: 'Aguardando sua aprovação',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};

type Filter = 'all' | 'active' | 'inspection' | 'disputed' | 'completed';

export const ContractorJobsList: React.FC<ContractorJobsListProps> = ({ onTrack }) => {
  const { currentUser, jobs } = useApp();

  const [filter, setFilter] = useState<Filter>('all');
  const [chatJob, setChatJob] = useState<ContractJob | null>(null);
  const [reviewJob, setReviewJob] = useState<ContractJob | null>(null);

  const myJobs = jobs.filter(j => (currentUser ? j.contractorId === currentUser.id : true));
  const match = (j: ContractJob, f: Filter) =>
    f === 'all' ? true
      : f === 'active' ? IN_PROGRESS.includes(j.status)
        : f === 'inspection' ? j.status === 'aguardando_vistoria' && j.escrowPayment.status === 'retido_escrow'
          : f === 'disputed' ? j.escrowPayment.status === 'em_contestacao'
            : j.status === 'concluido';

  const FILTERS: Array<{ id: Filter; label: string }> = [
    { id: 'all', label: 'Todos' },
    { id: 'active', label: 'Em andamento' },
    { id: 'inspection', label: 'Para aprovar' },
    { id: 'disputed', label: 'Em contestação' },
    { id: 'completed', label: 'Concluídos' },
  ];
  const list = myJobs.filter(j => match(j, filter));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Histórico</h1>
        <p className="text-sm text-muted mt-1">Todos os pedidos do condomínio, com o caminho de cada pagamento.</p>
      </div>

      <ContractorFinanceSummary jobs={myJobs} />

      <div className="flex gap-1 p-1 bg-surface border border-line rounded-lg overflow-x-auto scrollbar-none w-full lg:w-fit" role="tablist">
        {FILTERS.map(f => {
          const count = myJobs.filter(j => match(j, f.id)).length;
          const attention = (f.id === 'inspection' || f.id === 'disputed') && count > 0;
          return (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-md text-sm whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                filter === f.id ? 'bg-subtle text-ink font-semibold' : 'text-muted hover:text-ink'
              }`}
            >
              {f.label}
              <span className={`text-xs tabular-nums ${attention ? 'text-brand-ink font-semibold' : 'text-faint'}`}>{count}</span>
            </button>
          );
        })}
      </div>

      {list.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-line p-10 text-center anim-fade">
          <ClipboardCheck className="w-8 h-8 text-faint mx-auto" />
          <p className="mt-3 text-base font-semibold text-ink">Nada por aqui</p>
          <p className="text-sm text-muted mt-1">Nenhum pedido neste filtro.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((job, i) => {
            const p = job.escrowPayment;
            const needsApproval = job.status === 'aguardando_vistoria' && p.status === 'retido_escrow';
            return (
              <Reveal key={job.id} delay={Math.min(i, 6) * 0.03}>
                <article className="bg-surface rounded-2xl border border-line p-5 hover:shadow-md hover:border-line-strong transition-all">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <span className="text-ink-soft font-medium">{SERVICE_STATUS[job.status]}</span>
                        <span className="text-faint">·</span>
                        <span className="text-faint">#{job.id.replace('job-', '')}</span>
                      </div>
                      <h2 className="mt-1.5 text-base font-semibold text-ink">{job.title}</h2>
                      <p className="mt-1 text-sm text-muted line-clamp-2 whitespace-pre-line">{job.description}</p>
                      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                        <span className="flex items-center gap-1.5">
                          <CalendarDays className="w-4 h-4" />
                          {job.scheduledDate ? formatSchedule(job.scheduledDate, job.scheduledTime) : 'Data a combinar'}
                        </span>
                        <span>{job.providerName}</span>
                      </div>
                    </div>
                    <div className="md:text-right shrink-0 space-y-1.5">
                      <p className="text-lg font-semibold text-ink tabular-nums">{formatBRL(p.amount)}</p>
                      <EscrowBadge job={job} />
                      {(p.refundedAmount ?? 0) > 0 && (
                        <p className="text-xs text-rose-600">{formatBRL(p.refundedAmount!)} devolvidos</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-line flex flex-wrap items-center justify-end gap-2">
                    <button onClick={() => setChatJob(job)} className="px-3 py-2 rounded-lg text-sm text-ink-soft hover:bg-subtle flex items-center gap-1.5 cursor-pointer">
                      <MessageSquare className="w-4 h-4 text-muted" /> Chat do pedido
                    </button>
                    {job.status === 'concluido' && !job.contractorReviewed && (
                      <button onClick={() => setReviewJob(job)} className="px-3 py-2 rounded-lg text-sm font-medium text-ink bg-surface border border-line hover:bg-subtle flex items-center gap-1.5 cursor-pointer">
                        <Star className="w-4 h-4 text-amber-500" /> Avaliar
                      </button>
                    )}
                    {onTrack && (
                      needsApproval ? (
                        <button onClick={() => onTrack(job.id)} className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer">
                          Validar serviço
                        </button>
                      ) : (
                        <button onClick={() => onTrack(job.id)} className="px-3 py-2 rounded-lg text-sm font-medium text-ink bg-surface border border-line hover:bg-subtle flex items-center gap-1 cursor-pointer">
                          {IN_PROGRESS.includes(job.status) ? 'Acompanhar' : 'Ver detalhes'} <ChevronRight className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      )}

      {chatJob && <ServiceChatModal job={chatJob} onClose={() => setChatJob(null)} />}
      {reviewJob && <ReviewModal job={reviewJob} onClose={() => setReviewJob(null)} onSuccess={() => setReviewJob(null)} />}
    </div>
  );
};

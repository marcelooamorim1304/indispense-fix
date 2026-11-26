import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ContractJob } from '../../types';
import { getStatusPedido } from '../../data/status';
import {
  Building,
  Calendar,
  Clock,
  MessageSquare,
  CheckCircle2,
  Play,
  FileCheck,
  Star,
  Paperclip,
  Navigation,
  X,
  Hourglass,
} from 'lucide-react';
import { ServiceChatModal } from '../chat/ServiceChatModal';
import { EscrowBadge } from '../escrow/EscrowPanels';
import { ReviewModal } from '../contractor/ReviewModal';
import { Portal } from '../common/Portal';
import { PLATFORM_FEE_RATE } from '../../lib/escrow';

/** Status que contam como "nova solicitação" para o prestador */
export const PROVIDER_PENDING_STATUSES = ['triagem_indispense', 'solicitado', 'em_negociacao'];
/** Status de serviços em andamento */
export const PROVIDER_ACTIVE_STATUSES = ['agendado', 'tecnico_a_caminho', 'em_execucao', 'aguardando_vistoria'];

const formatBRL = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * PRESTADOR: a taxa da plataforma é descontada dele — aqui ela aparece de forma explícita.
 * "Valor do serviço R$ 140,00 · Taxa Indispense Fix (12%) − R$ 16,80 · Você recebe R$ 123,20"
 * Em reembolso parcial, a conta é sobre o que ficou para o técnico; em reembolso total, ele não recebe.
 */
const ProviderEarnings: React.FC<{ job: ContractJob }> = ({ job }) => {
  const p = job.escrowPayment;
  const refunded = p.refundedAmount ?? 0;
  const base = Math.max(0, p.amount - refunded);
  const net = p.status === 'estornado' ? 0 : p.status === 'reembolsado_parcial' ? (p.releasedNet ?? 0) : p.providerNet;
  const fee = p.status === 'estornado' ? 0 : p.status === 'reembolsado_parcial' ? base - net : p.platformFee;
  const pct = Math.round(PLATFORM_FEE_RATE * 100);
  return (
    <dl className="text-xs text-muted space-y-0.5 tabular-nums">
      <div className="flex lg:justify-end gap-2"><dt>Valor do serviço</dt><dd className="text-ink-soft">{formatBRL(p.amount)}</dd></div>
      {refunded > 0 && (
        <div className="flex lg:justify-end gap-2"><dt>Reembolso ao condomínio</dt><dd className="text-rose-600">− {formatBRL(refunded)}</dd></div>
      )}
      <div className="flex lg:justify-end gap-2"><dt>Taxa Indispense Fix ({pct}%)</dt><dd className="text-ink-soft">− {formatBRL(fee)}</dd></div>
      <div className="flex lg:justify-end items-baseline gap-2 pt-1">
        <dt className="text-sm text-ink-soft font-medium">Você recebe</dt>
        <dd className="text-lg font-semibold text-ink">{formatBRL(net)}</dd>
      </div>
    </dl>
  );
};
const formatDateBR = (iso: string) => {
  const [y, m, d] = (iso || '').split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
};

export const RequestsManager: React.FC = () => {
  const {
    currentUser,
    jobs,
    acceptJobRequest,
    declineJobRequest,
    setTechnicianOnTheWay,
    startJobExecution,
    submitJobCompletion,
  } = useApp();

  const providerId = currentUser?.id;
  const providerJobs = jobs.filter((j) => j.providerId === providerId);

  const pendingRequests = providerJobs.filter((j) => PROVIDER_PENDING_STATUSES.includes(j.status));
  const activeJobs = providerJobs.filter((j) => PROVIDER_ACTIVE_STATUSES.includes(j.status));
  const completedJobs = providerJobs.filter((j) => ['concluido', 'cancelado'].includes(j.status));

  const [activeTab, setActiveTab] = useState<'pending' | 'active' | 'completed'>(
    pendingRequests.length > 0 ? 'pending' : 'active'
  );
  const [activeChatJob, setActiveChatJob] = useState<ContractJob | null>(null);
  const [activeReviewJob, setActiveReviewJob] = useState<ContractJob | null>(null);
  const [completingJob, setCompletingJob] = useState<ContractJob | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');
  const [completionFiles, setCompletionFiles] = useState<string[]>([]);
  // arquivos reais escolhidos (sobem para o Storage quando o Supabase está ligado)
  const realFiles = React.useRef<File[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const currentList = activeTab === 'pending' ? pendingRequests : activeTab === 'active' ? activeJobs : completedJobs;

  const handleConfirmCompletion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingJob || !completionNotes.trim()) return;
    submitJobCompletion(
      completingJob.id,
      completionNotes.trim(),
      completionFiles.length ? completionFiles : undefined,
      realFiles.current.filter(f => completionFiles.includes(f.name)),
    );
    setCompletingJob(null);
    setCompletionNotes('');
    setCompletionFiles([]);
    realFiles.current = [];
  };

  const tabClass = (tab: typeof activeTab) =>
    `px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
      activeTab === tab ? 'bg-surface text-ink shadow-xs font-semibold' : 'text-muted hover:text-ink'
    }`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-ink tracking-tight">Chamados</h2>
          <p className="text-sm text-muted mt-0.5">
            Aceite novos pedidos, atualize o andamento e envie a conclusão para o síndico validar.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-subtle border border-line rounded-lg text-xs font-medium">
          <button onClick={() => setActiveTab('pending')} className={tabClass('pending')}>
            <span>Novos</span>
            {pendingRequests.length > 0 && (
              <span className="min-w-4 h-4 px-1 rounded-full bg-brand text-white text-[10px] flex items-center justify-center font-bold">
                {pendingRequests.length}
              </span>
            )}
          </button>
          <button onClick={() => setActiveTab('active')} className={tabClass('active')}>
            Em andamento ({activeJobs.length})
          </button>
          <button onClick={() => setActiveTab('completed')} className={tabClass('completed')}>
            Histórico ({completedJobs.length})
          </button>
        </div>
      </div>

      {currentList.length === 0 ? (
        <div className="bg-surface rounded-xl border border-line p-12 text-center">
          <Building className="w-10 h-10 text-faint mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-ink">Nada por aqui</h3>
          <p className="text-sm text-muted mt-1">
            {activeTab === 'pending'
              ? 'Novos pedidos dos condomínios aparecem aqui.'
              : activeTab === 'active'
              ? 'Você não tem serviços agendados ou em execução.'
              : 'Serviços finalizados e cancelados ficam registrados aqui.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {currentList.map((job) => (
            <div
              key={job.id}
              className={`bg-surface rounded-xl border p-5 shadow-xs transition-all anim-pop ${
                job.status === 'aguardando_vistoria' ? 'border-emerald-300' : 'border-line hover:border-line-strong'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap text-xs text-muted">
                    <span className="font-mono">#{job.id}</span>
                    <span>·</span>
                    <span>{job.category}</span>
                    <span>·</span>
                    <span className="font-semibold text-ink-soft">{job.condoName}</span>
                    {job.urgency === 'emergencial' && (
                      <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                        Emergência
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-semibold text-ink">{job.title}</h3>

                  <p className="text-sm text-ink-soft leading-relaxed whitespace-pre-line line-clamp-3">
                    {job.description}
                  </p>

                  <div className="flex items-center gap-4 text-xs text-muted pt-1 flex-wrap">
                    <span>{job.condoAddress}</span>
                    {job.scheduledDate && (
                      <span className="flex items-center gap-1 text-ink-soft font-medium">
                        <Calendar className="w-3.5 h-3.5 text-muted" />
                        {formatDateBR(job.scheduledDate)} · {job.scheduledTime}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-3 border-t lg:border-t-0 pt-3 lg:pt-0 border-line flex-shrink-0">
                  <div className="text-left lg:text-right">
                    <ProviderEarnings job={job} />
                    <span className="block mt-1.5"><EscrowBadge job={job} short /></span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => setActiveChatJob(job)}
                      className="px-3 py-2 text-xs font-semibold text-ink-soft bg-subtle hover:bg-hover border border-line rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-muted" />
                      Chat
                    </button>

                    {(job.status === 'triagem_indispense' || job.status === 'solicitado') && (
                      <>
                        <button
                          onClick={() => declineJobRequest(job.id)}
                          className="px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer transition-colors"
                        >
                          Recusar
                        </button>
                        <button
                          onClick={() => {
                            acceptJobRequest(job.id);
                            setActiveTab('active');
                          }}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Aceitar
                        </button>
                      </>
                    )}

                    {job.status === 'em_negociacao' && (
                      <span className="text-xs font-medium text-amber-800 flex items-center gap-1.5 bg-amber-50 px-3 py-2 rounded-lg border border-amber-200">
                        <Hourglass className="w-3.5 h-3.5" />
                        Aguardando agendamento e pagamento do síndico
                      </span>
                    )}

                    {job.status === 'agendado' && (
                      <button
                        onClick={() => setTechnicianOnTheWay(job.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-accent hover:bg-accent-hover rounded-lg flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Técnico a caminho
                      </button>
                    )}

                    {job.status === 'tecnico_a_caminho' && (
                      <button
                        onClick={() => startJobExecution(job.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-accent hover:bg-accent-hover rounded-lg flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Iniciar serviço
                      </button>
                    )}

                    {job.status === 'em_execucao' && (
                      <button
                        onClick={() => {
                          setCompletingJob(job);
                          setCompletionNotes('Serviço concluído e testado na presença do responsável.');
                          setCompletionFiles([]);
                        }}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <FileCheck className="w-3.5 h-3.5" />
                        Marcar como concluído + enviar laudo
                      </button>
                    )}

                    {job.status === 'aguardando_vistoria' && (
                      <span className="text-xs font-medium text-emerald-800 flex items-center gap-1.5 bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-200">
                        <Clock className="w-3.5 h-3.5" />
                        {getStatusPedido(job, 'prestador').key === 'em_contestacao' ? 'Síndico relatou um problema · em mediação' : 'Aguardando aprovação do síndico (até 3 dias)'}
                      </span>
                    )}

                    {job.status === 'cancelado' && (
                      <span className="text-xs font-medium text-muted bg-subtle px-3 py-2 rounded-lg border border-line">
                        Cancelado
                      </span>
                    )}

                    {job.status === 'concluido' && !job.providerReviewed && (
                      <button
                        onClick={() => setActiveReviewJob(job)}
                        className="px-3 py-2 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        Avaliar condomínio
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal de conclusão */}
      {completingJob && (
        <Portal>
        <div
          className="fixed inset-0 z-50 bg-gray-900/50 backdrop-blur-sm flex items-center justify-center p-4 anim-fade"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setCompletingJob(null); }}
        >
          <div role="dialog" aria-modal="true" aria-label="Marcar como concluído" className="bg-surface w-full max-w-lg max-h-[90vh] rounded-2xl shadow-xl border border-line overflow-hidden flex flex-col anim-pop">
            <div className="p-5 border-b border-line flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-ink">Marcar como concluído</h3>
                <p className="text-xs text-muted truncate">
                  {completingJob.title} · {completingJob.condoName}
                </p>
              </div>
              <button
                onClick={() => setCompletingJob(null)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-hover cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCompletion} className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              <p className="text-sm text-ink-soft bg-subtle border border-line rounded-xl p-3">
                O síndico tem 3 dias para aprovar ou relatar um problema. Se ele não responder nesse prazo, o pagamento é liberado para você automaticamente.
              </p>

              <div>
                <label className="block text-xs font-semibold text-ink-soft mb-1">O que foi feito *</label>
                <textarea
                  rows={3}
                  required
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                  placeholder="Descreva o serviço realizado e os testes feitos"
                  className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:outline-none focus:border-brand text-ink"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-soft mb-1">Fotos e documentos</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files ?? []);
                    const names = picked.map((f) => f.name);
                    realFiles.current = [...realFiles.current, ...picked].slice(0, 8);
                    if (names.length) setCompletionFiles((prev) => [...prev, ...names].slice(0, 8));
                    e.target.value = '';
                  }}
                />
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-2 border border-dashed border-line-strong rounded-lg hover:bg-hover text-xs font-medium text-ink-soft flex items-center gap-1.5 cursor-pointer"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    Anexar laudo e fotos
                  </button>
                  {completionFiles.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setCompletionFiles(['Laudo_tecnico.pdf', 'Foto_antes.jpg', 'Foto_depois.jpg'])}
                      className="px-3 py-2 rounded-lg text-xs font-medium text-brand-ink hover:bg-brand-soft cursor-pointer"
                    >
                      Usar laudo de exemplo (demo)
                    </button>
                  )}
                  {completionFiles.map((name, i) => (
                    <span key={i} className="text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-1 rounded-md">
                      {name}
                    </span>
                  ))}
                </div>
              </div>
              </div>

              {/* rodapé sempre visível */}
              <div className="shrink-0 px-5 py-4 border-t border-line bg-surface flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCompletingJob(null)}
                  className="px-4 py-2 text-xs font-semibold text-muted hover:text-ink hover:bg-hover rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg shadow-xs cursor-pointer"
                >
                  Enviar laudo ao síndico
                </button>
              </div>
            </form>
          </div>
        </div>
        </Portal>
      )}

      {activeChatJob && <ServiceChatModal job={activeChatJob} onClose={() => setActiveChatJob(null)} />}

      {activeReviewJob && (
        <ReviewModal
          job={activeReviewJob}
          onClose={() => setActiveReviewJob(null)}
          onSuccess={() => setActiveReviewJob(null)}
        />
      )}
    </div>
  );
};

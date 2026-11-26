import React, { useEffect, useState } from 'react';
import { useApp, formatBRL, formatSchedule, toLocalISODate } from '../../context/AppContext';
import { ContractJob, JobStatus } from '../../types';
import { getStatusPedido } from '../../data/status';
import { ArrowLeft, MessageSquare, MapPin, CalendarDays, Check, ClipboardCheck, Star, History, Wrench, AlertTriangle } from 'lucide-react';
import { ServiceChatModal } from '../chat/ServiceChatModal';
import { ReviewModal } from '../contractor/ReviewModal';
import { GatewayCheckout } from '../payment/GatewayCheckout';
import { nextVisit } from '../../lib/schedule';
import { PaymentCard, ApprovalPanel, DisputePanel, DisputeResultNote, CustodyNotice, ContractorFinanceSummary, ReleasedPanel } from '../escrow/EscrowPanels';

interface OrderTrackingViewProps {
  selectedJobId?: string | null;
  onBackToHome?: () => void;
  onGoToHistory?: () => void;
  /** Demo: troca para a visão do técnico */
  onViewAsProvider?: (jobId: string) => void;
}

const ACTIVE: JobStatus[] = ['triagem_indispense', 'solicitado', 'em_negociacao', 'agendado', 'tecnico_a_caminho', 'em_execucao', 'aguardando_vistoria'];

const STEPS = [
  { label: 'Recebido', hint: 'Pedido confirmado' },
  { label: 'Técnico a caminho', hint: 'Em deslocamento' },
  { label: 'Em execução', hint: 'No condomínio' },
  { label: 'Finalizado', hint: 'Aguardando sua aprovação' },
];

const stepOf = (s: JobStatus): number => {
  switch (s) {
    case 'tecnico_a_caminho': return 1;
    case 'em_execucao': return 2;
    case 'aguardando_vistoria':
    case 'concluido': return 3;
    default: return 0;
  }
};

const HEADLINE: Record<JobStatus, { title: string; text: string }> = {
  triagem_indispense: { title: 'Pedido recebido', text: 'Estamos confirmando o técnico para o horário escolhido.' },
  solicitado: { title: 'Pedido recebido', text: 'Estamos confirmando o técnico para o horário escolhido.' },
  em_negociacao: { title: 'Aguardando confirmação', text: 'O prestador aceitou. Falta só confirmar o pagamento.' },
  agendado: { title: 'Visita agendada', text: 'O técnico já está confirmado para a data combinada.' },
  tecnico_a_caminho: { title: 'Técnico a caminho', text: 'Chegada prevista em 15 a 25 minutos.' },
  em_execucao: { title: 'Serviço em andamento', text: 'O técnico está trabalhando no local. Quando terminar, ele envia o laudo para você aprovar.' },
  aguardando_vistoria: { title: 'Serviço concluído', text: 'O técnico enviou o laudo. Confira e aprove para liberar o pagamento.' },
  concluido: { title: 'Finalizado', text: 'Serviço encerrado.' },
  cancelado: { title: 'Pedido cancelado', text: 'Este pedido foi cancelado. Se havia pagamento, ele foi devolvido.' },
};

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({ selectedJobId, onBackToHome, onGoToHistory, onViewAsProvider }) => {
  const { currentUser, jobs, confirmScheduleAndEscrowPayment, demoStepMs, setTrackedJobId } = useApp();

  const [chatJob, setChatJob] = useState<ContractJob | null>(null);
  const [reviewJob, setReviewJob] = useState<ContractJob | null>(null);
  const [releasedFlash, setReleasedFlash] = useState<string | null>(null);

  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const myJobs = jobs.filter(j => (currentUser ? j.contractorId === currentUser.id : true));
  const activeJobs = myJobs.filter(j => ACTIVE.includes(j.status));
  const job = myJobs.find(j => j.id === selectedJobId) || activeJobs[0];

  const summary = <ContractorFinanceSummary jobs={myJobs} />;

  if (!job) {
    return (
      <div className="max-w-4xl mx-auto space-y-5">
        {summary}
        <div className="max-w-md mx-auto py-12 text-center anim-fade">
          <div className="w-14 h-14 rounded-2xl bg-surface border border-line flex items-center justify-center mx-auto">
            <ClipboardCheck className="w-7 h-7 text-muted" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-ink">Nenhum pedido em andamento</h2>
          <p className="mt-1 text-sm text-muted">Quando você solicitar um serviço, ele aparece aqui com o passo a passo do atendimento.</p>
          <div className="mt-6 flex justify-center gap-2">
            {onBackToHome && (
              <button onClick={onBackToHome} className="px-4 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-semibold cursor-pointer">
                Solicitar serviço
              </button>
            )}
            {onGoToHistory && (
              <button onClick={onGoToHistory} className="px-4 py-2.5 rounded-lg bg-surface border border-line hover:bg-subtle text-ink text-sm font-medium cursor-pointer">
                Ver histórico
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const step = stepOf(job.status);
  const pay = job.escrowPayment;
  const cancelled = job.status === 'cancelado';
  const awaitingPayment = pay.status === 'pendente_pagamento' && !cancelled;
  const disputed = getStatusPedido(job, 'sindico').key === 'em_contestacao';
  const headline = disputed
    ? { title: 'Em contestação', text: 'Você relatou um problema. O pagamento fica retido até a mediação.' }
    : job.status === 'concluido' && pay.status === 'reembolsado_parcial'
      ? { title: 'Finalizado com acordo', text: 'Parte do valor voltou para o condomínio e o restante foi para o técnico.' }
      : job.status === 'concluido'
        ? { title: 'Finalizado', text: 'Serviço aprovado e pagamento liberado ao técnico.' }
        : HEADLINE[job.status];

  const autoStatuses: JobStatus[] = ['triagem_indispense', 'agendado', 'tecnico_a_caminho'];
  const demoRunning = !!job.autoAdvance && pay.status === 'retido_escrow' && autoStatuses.includes(job.status);
  const secondsLeft = Math.max(0, Math.ceil((new Date(job.updatedAt).getTime() + demoStepMs - now) / 1000));

  const progressPct = cancelled ? 0 : (step / (STEPS.length - 1)) * 100;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBackToHome && (
            <button onClick={onBackToHome} aria-label="Voltar para o início" className="p-2 rounded-lg bg-surface border border-line text-muted hover:text-ink hover:bg-subtle cursor-pointer">
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-ink">Ordens ativas</h1>
            <p className="text-sm text-muted truncate">Pedido #{job.id.replace('job-', '')} · {job.title}</p>
          </div>
        </div>
        {onGoToHistory && (
          <button onClick={onGoToHistory} className="self-start sm:self-auto px-3 py-2 rounded-lg text-sm text-ink-soft hover:bg-surface border border-transparent hover:border-line flex items-center gap-1.5 cursor-pointer">
            <History className="w-4 h-4" /> Histórico
          </button>
        )}
      </div>

      {summary}

      {activeJobs.length > 1 && (
        <div className="flex gap-2 overflow-x-auto scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
          {activeJobs.map(j => (
            <button
              key={j.id}
              onClick={() => setTrackedJobId(j.id)}
              className={`px-3 py-1.5 rounded-full text-sm whitespace-nowrap border transition-colors cursor-pointer ${
                j.id === job.id ? 'bg-ink text-white border-ink' : 'bg-surface text-ink-soft border-line hover:border-line-strong'
              }`}
            >
              {j.title.length > 32 ? `${j.title.slice(0, 32)}…` : j.title}
            </button>
          ))}
        </div>
      )}

      <section className="bg-surface rounded-2xl border border-line shadow-sm overflow-hidden" aria-live="polite">
        <div className="p-5 sm:p-6">
          <div key={`${job.status}-${pay.status}`} className="anim-fade">
            <h2 className={`text-2xl font-bold ${cancelled ? 'text-rose-600' : disputed ? 'text-amber-700' : 'text-ink'}`}>{headline.title}</h2>
            <p className="text-sm text-muted mt-1">{headline.text}</p>
          </div>

          {pay.status === 'retido_escrow' && step < 3 && <CustodyNotice className="mt-4" />}

          {!cancelled && (
            <ol className="relative mt-8 grid grid-cols-4" aria-label="Etapas do atendimento">
              <li className="absolute left-[12.5%] right-[12.5%] top-4 h-0.5 bg-line list-none" aria-hidden="true">
                <div className="h-full bg-emerald-500 transition-all duration-700 ease-out" style={{ width: `${progressPct}%` }} />
              </li>
              {STEPS.map((s, i) => {
                // contestação aberta: o passo 4 é a análise da equipe (não "aguardando sua aprovação")
                const inReview = disputed && i === 3;
                const done = !inReview && (i < step || job.status === 'concluido');
                const current = inReview || (i === step && job.status !== 'concluido');
                return (
                  <li key={s.label} className="relative flex flex-col items-center text-center px-1" aria-current={current ? 'step' : undefined}>
                    <span
                      className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-500 ${
                        inReview ? 'bg-amber-500 text-white'
                          : done ? 'bg-emerald-500 text-white' : current ? 'bg-surface border-2 border-emerald-500 text-emerald-700' : 'bg-surface border border-line text-faint'
                      }`}
                    >
                      {current && <span className={`absolute inset-0 rounded-full animate-ping ${inReview ? 'bg-amber-400/30' : 'bg-emerald-400/30'}`} />}
                      {inReview ? <AlertTriangle className="w-4 h-4" /> : done ? <Check className="w-4 h-4" /> : i + 1}
                    </span>
                    <span className={`mt-2 text-xs sm:text-sm font-medium ${inReview ? 'text-amber-800' : done || current ? 'text-ink' : 'text-faint'}`}>
                      {inReview ? 'Em análise pela Indispense Fix' : s.label}
                    </span>
                    <span className="hidden sm:block text-xs text-muted">
                      {inReview ? 'Contestação aberta' : i === 3 && job.status === 'concluido' ? 'Encerrado' : s.hint}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {demoRunning && (
            <p className="mt-6 text-xs text-faint text-center">Demonstração: próxima etapa em {secondsLeft}s</p>
          )}
        </div>

        {/* Em execução: na demo, quem conclui é o técnico */}
        {job.status === 'em_execucao' && pay.status === 'retido_escrow' && onViewAsProvider && (
          <div className="border-t border-line px-5 sm:px-6 py-4 bg-subtle/60 flex flex-col sm:flex-row sm:items-center gap-3 anim-fade">
            <p className="text-sm text-ink-soft flex-1">
              <span className="font-medium text-ink">Demonstração:</span> o técnico precisa marcar o serviço como concluído e enviar o laudo.
            </p>
            <button onClick={() => onViewAsProvider(job.id)} className="px-4 py-2 rounded-lg bg-surface border border-line hover:bg-hover text-sm font-medium text-ink flex items-center gap-2 cursor-pointer">
              <Wrench className="w-4 h-4 text-muted" /> Ver como técnico <span className="text-muted font-normal hidden sm:inline">· {job.providerName}</span>
            </button>
          </div>
        )}

        {job.status === 'aguardando_vistoria' && pay.status === 'retido_escrow' && (
          <div className="border-t border-line">
            <ApprovalPanel
              job={job}
              onApproved={() => {
                const approved = job;
                setTrackedJobId(approved.id); // mantém este pedido na tela depois de concluído
                setReleasedFlash(approved.id);
                window.setTimeout(() => {
                  setReleasedFlash(null);
                  if (!approved.contractorReviewed) setReviewJob(approved);
                }, 2200);
              }}
            />
          </div>
        )}

        {releasedFlash === job.id && (
          <div className="border-t border-line">
            <ReleasedPanel job={job} />
          </div>
        )}

        {disputed && (
          <div className="border-t border-line">
            <DisputePanel job={job} />
          </div>
        )}

        {!disputed && job.dispute?.resolution && (
          <div className="border-t border-line">
            <DisputeResultNote job={job} />
          </div>
        )}

        {job.status === 'concluido' && !job.contractorReviewed && releasedFlash !== job.id && (
          <div className="border-t border-line p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-ink-soft">Como foi o atendimento? Sua avaliação ajuda outros síndicos.</p>
            <button onClick={() => setReviewJob(job)} className="px-4 py-2 rounded-lg bg-surface border border-line hover:bg-subtle text-sm font-medium text-ink flex items-center gap-1.5 cursor-pointer">
              <Star className="w-4 h-4 text-amber-500" /> Avaliar
            </button>
          </div>
        )}

        {awaitingPayment && (
          <div className="border-t border-line p-5 sm:p-6 space-y-4 anim-fade">
            <div>
              <p className="text-sm font-semibold text-ink">Aguardando pagamento · {formatBRL(job.agreedPrice)}</p>
              <p className="text-sm text-muted mt-0.5">O técnico é enviado assim que o pagamento for confirmado. O valor fica guardado até você aprovar o serviço.</p>
            </div>
            <div className="max-w-xl">
              <GatewayCheckout
                key={job.id}
                amount={job.agreedPrice}
                description={job.title}
                payerName={job.condoName}
                onPaid={({ method, gateway }) => {
                  const v = nextVisit(job.scheduledDate, job.scheduledTime); // nunca no passado
                  confirmScheduleAndEscrowPayment(job.id, v.date, v.time, method, undefined, gateway);
                }}
              />
            </div>
          </div>
        )}
      </section>

      <PaymentCard job={job} />

      <section className="grid sm:grid-cols-2 gap-3">
        <Info icon={<CalendarDays className="w-4 h-4" />} label="Quando" value={job.scheduledDate ? formatSchedule(job.scheduledDate, job.scheduledTime) : 'A combinar'} />
        <Info icon={<MapPin className="w-4 h-4" />} label="Onde" value={job.condoName} />
      </section>

      <section className="bg-surface rounded-2xl border border-line p-5 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-accent text-white flex items-center justify-center text-sm font-semibold shrink-0">
          {job.providerName.slice(0, 2).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-ink">{job.providerName}</p>
          <p className="text-sm text-muted">Prestador responsável · técnico verificado</p>
        </div>
        <button onClick={() => setChatJob(job)} className="px-4 py-2 rounded-lg bg-surface border border-line hover:bg-subtle text-sm font-medium text-ink flex items-center justify-center gap-2 cursor-pointer">
          <MessageSquare className="w-4 h-4 text-muted" /> Chat do pedido
        </button>
      </section>

      {chatJob && <ServiceChatModal job={chatJob} onClose={() => setChatJob(null)} />}
      {reviewJob && <ReviewModal job={reviewJob} onClose={() => setReviewJob(null)} onSuccess={() => setReviewJob(null)} />}
    </div>
  );
};

const Info: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({ icon, label, value }) => (
  <div className="bg-surface rounded-xl border border-line p-4">
    <p className="text-xs text-muted flex items-center gap-1.5">{icon} {label}</p>
    <p className="text-sm font-medium text-ink mt-1">{value}</p>
  </div>
);

import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ChevronRight, Search, Star } from 'lucide-react';
import { toast } from 'sonner';
import { ContractJob, JobStatus, EscrowPayment } from '../../types';
import { EscrowDetailsModal } from '../escrow/EscrowDetailsModal';
import { GatewayPanel } from './GatewayPanel';
import { VerificationQueue } from './VerificationQueue';
import { DisputesPanel } from './DisputesPanel';

type AdminTab = 'overview' | 'escrow' | 'gateway' | 'verifications' | 'disputes' | 'jobs' | 'providers' | 'condos';
const ADMIN_TABS: Array<{ id: AdminTab; label: string }> = [
  { id: 'overview', label: 'Visão geral' },
  { id: 'escrow', label: 'Pagamentos em garantia' },
  { id: 'gateway', label: 'Gateway' },
  { id: 'verifications', label: 'Verificações' },
  { id: 'disputes', label: 'Contestações' },
  { id: 'jobs', label: 'Pedidos' },
  { id: 'providers', label: 'Prestadores' },
  { id: 'condos', label: 'Condomínios' },
];

interface AdminDashboardProps {
  currentTab?: string;
  onTabChange?: (tab: string) => void;
}

const formatBRL = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

const JOB_STATUS: Record<JobStatus, { label: string; classes: string }> = {
  triagem_indispense: { label: 'Novo', classes: 'bg-subtle text-ink-soft border-line' },
  solicitado: { label: 'Solicitado', classes: 'bg-subtle text-ink-soft border-line' },
  em_negociacao: { label: 'Em negociação', classes: 'bg-purple-50 text-purple-800 border-purple-200' },
  agendado: { label: 'Agendado', classes: 'bg-blue-50 text-blue-800 border-blue-200' },
  tecnico_a_caminho: { label: 'Técnico a caminho', classes: 'bg-blue-50 text-blue-800 border-blue-200' },
  em_execucao: { label: 'Em execução', classes: 'bg-cyan-50 text-cyan-800 border-cyan-200' },
  aguardando_vistoria: { label: 'Aguardando validação', classes: 'bg-amber-50 text-amber-800 border-amber-200' },
  concluido: { label: 'Concluído', classes: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  cancelado: { label: 'Cancelado', classes: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const ESCROW_STATUS: Record<EscrowPayment['status'], { label: string; classes: string }> = {
  pendente_pagamento: { label: 'Aguardando pagamento', classes: 'bg-subtle text-muted border-line' },
  retido_escrow: { label: 'Pago – em custódia', classes: 'bg-sky-50 text-sky-700 border-sky-200' },
  liberado_ao_prestador: { label: 'Liberado ao técnico', classes: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  em_contestacao: { label: 'Em contestação', classes: 'bg-amber-50 text-amber-800 border-amber-200' },
  estornado: { label: 'Reembolsado', classes: 'bg-rose-50 text-rose-700 border-rose-200' },
  reembolsado_parcial: { label: 'Reembolsado (parcial)', classes: 'bg-rose-50 text-rose-700 border-rose-200' },
};

/** Status único: pedido contestado aparece "Em contestação" em todas as listas do admin */
const StatusPill: React.FC<{ job: ContractJob }> = ({ job }) => {
  const s = job.escrowPayment.status === 'em_contestacao'
    ? { label: 'Em contestação', classes: 'bg-amber-50 text-amber-800 border-amber-300 font-semibold' }
    : JOB_STATUS[job.status] ?? JOB_STATUS.triagem_indispense;
  return <span className={`px-2 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap ${s.classes}`}>{s.label}</span>;
};

const EscrowPill: React.FC<{ job: ContractJob }> = ({ job }) => {
  const s =
    job.status === 'cancelado' && job.escrowPayment.status !== 'liberado_ao_prestador'
      ? ESCROW_STATUS.estornado
      : ESCROW_STATUS[job.escrowPayment.status] ?? ESCROW_STATUS.pendente_pagamento;
  return <span className={`px-2 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap ${s.classes}`}>{s.label}</span>;
};

const canRelease = (job: ContractJob) =>
  job.escrowPayment.status === 'retido_escrow' && job.status !== 'cancelado' && job.status !== 'concluido';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ currentTab, onTabChange }) => {
  const { currentUser, jobs, allProviders, allContractors, approveJobAndReleaseEscrow } = useApp();

  // Controlado pelo menu do topo; mantém estado interno só como fallback
  const [internalTab, setInternalTab] = useState<AdminTab>('overview');
  const activeTab: AdminTab = (ADMIN_TABS.some((t) => t.id === currentTab) ? currentTab : internalTab) as AdminTab;
  const goTo = (tab: AdminTab) => (onTabChange ? onTabChange(tab) : setInternalTab(tab));

  const [searchTerm, setSearchTerm] = useState('');
  const [escrowModalJobId, setEscrowModalJobId] = useState<string | null>(null);
  const escrowModalJob = jobs.find((j) => j.id === escrowModalJobId) || null;

  const paidJobs = jobs.filter((j) => j.escrowPayment.status !== 'pendente_pagamento' && j.status !== 'cancelado');
  const totalVolume = paidJobs.reduce((acc, j) => acc + (j.agreedPrice || 0), 0);
  const inEscrow = jobs
    .filter((j) => (j.escrowPayment.status === 'retido_escrow' || j.escrowPayment.status === 'em_contestacao') && j.status !== 'cancelado')
    .reduce((acc, j) => acc + (j.agreedPrice || 0), 0);
  // Receita realizada: só o que já foi liberado ao técnico. Prevista: taxa do que está em custódia.
  const realizedRevenue = jobs.reduce((acc, j) => {
    const p = j.escrowPayment;
    if (p.status === 'liberado_ao_prestador') return acc + (p.amount - (p.releasedNet ?? p.providerNet));
    if (p.status === 'reembolsado_parcial') return acc + (p.amount - (p.refundedAmount ?? 0) - (p.releasedNet ?? 0));
    return acc;
  }, 0);
  const expectedRevenue = jobs
    .filter((j) => j.escrowPayment.status === 'retido_escrow' || j.escrowPayment.status === 'em_contestacao')
    .reduce((acc, j) => acc + (j.escrowPayment.platformFee || 0), 0);
  const disputedJobs = jobs.filter((j) => j.escrowPayment.status === 'em_contestacao');
  const disputedAmount = disputedJobs.reduce((acc, j) => acc + j.escrowPayment.amount, 0);

  const handleManualRelease = (jobId: string) => {
    approveJobAndReleaseEscrow(jobId);
    toast.success('Pagamento liberado', { description: `Pedido #${jobId} repassado ao prestador.` });
  };

  const ReleaseButton: React.FC<{ job: ContractJob }> = ({ job }) =>
    canRelease(job) ? (
      <button
        type="button"
        onClick={() => handleManualRelease(job.id)}
        className="px-3 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-semibold transition-colors shadow-xs cursor-pointer"
        title="Liberar o pagamento em garantia para o prestador"
      >
        Liberar
      </button>
    ) : null;

  const filteredJobs = jobs.filter((j) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      j.title.toLowerCase().includes(q) ||
      j.contractorName.toLowerCase().includes(q) ||
      j.providerName.toLowerCase().includes(q) ||
      j.id.toLowerCase().includes(q)
    );
  });

  const card = 'bg-surface rounded-2xl p-5 sm:p-6 border border-line shadow-xs';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* A navegação entre seções fica só no menu do topo.
          Saudação + resumo só na Visão geral; páginas internas mostram apenas o título da seção. */}
      {activeTab === 'overview' ? (
        <div>
          <p className="text-sm text-muted">Administração</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink mt-1">
            Olá, {currentUser?.name?.split(' ')[0] || 'Admin'}
          </h1>
          <p className="text-sm text-muted mt-1">Pedidos, pagamentos em garantia e cadastros da plataforma.</p>
        </div>
      ) : (
        <div>
          <p className="text-sm text-muted">Administração</p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink mt-1">{ADMIN_TABS.find((t) => t.id === activeTab)?.label}</h1>
        </div>
      )}

      {activeTab === 'overview' && (
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <button type="button" onClick={() => goTo('disputes')} className={`${card} text-left hover:shadow-sm transition-all cursor-pointer ${disputedJobs.length ? 'border-amber-300 bg-amber-50/40 hover:border-amber-400' : 'hover:border-line-strong'}`}>
          <span className="text-sm text-muted">Em contestação</span>
          <p className={`text-2xl font-semibold tabular-nums mt-1 ${disputedJobs.length ? 'text-amber-800' : 'text-ink'}`}>{disputedJobs.length}</p>
          <p className="text-xs text-muted mt-1 flex items-center gap-1">
            {disputedJobs.length ? `${formatBRL(disputedAmount)} retidos` : 'Nenhuma aberta'} <ChevronRight className="w-3 h-3" />
          </p>
        </button>
        <div className={card}>
          <span className="text-sm text-muted">Volume pago</span>
          <p className="text-2xl font-semibold text-ink tabular-nums mt-1">{formatBRL(totalVolume)}</p>
          <p className="text-xs text-muted mt-1">{paidJobs.length} pedido(s)</p>
        </div>
        <button type="button" onClick={() => goTo('escrow')} className={`${card} text-left hover:border-line-strong hover:shadow-sm transition-all cursor-pointer`}>
          <span className="text-sm text-muted">Em garantia agora</span>
          <p className="text-2xl font-semibold text-ink tabular-nums mt-1">{formatBRL(inEscrow)}</p>
          <p className="text-xs text-muted mt-1 flex items-center gap-1">
            Ver pagamentos <ChevronRight className="w-3 h-3" />
          </p>
        </button>
        <div className={card}>
          <span className="text-sm text-muted">Receita realizada</span>
          <p className="text-2xl font-semibold text-emerald-700 tabular-nums mt-1">{formatBRL(realizedRevenue)}</p>
          <p className="text-xs text-muted mt-1">12% dos pedidos liberados</p>
        </div>
        <div className={card}>
          <span className="text-sm text-muted">Receita prevista</span>
          <p className="text-2xl font-semibold text-ink tabular-nums mt-1">{formatBRL(expectedRevenue)}</p>
          <p className="text-xs text-muted mt-1">12% do que está em custódia</p>
        </div>
      </div>
      )}

      <div key={activeTab} className="anim-pop">
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className={`lg:col-span-2 ${card} space-y-4`}>
              <div className="flex items-center justify-between pb-3 border-b border-line">
                <div>
                  <h3 className="text-base font-semibold text-ink">Pedidos recentes</h3>
                  <p className="text-sm text-muted">Acompanhe o andamento e libere pagamentos validados.</p>
                </div>
                <button
                  onClick={() => goTo('jobs')}
                  className="text-xs font-semibold text-brand-ink hover:underline cursor-pointer flex items-center gap-1 shrink-0"
                >
                  Ver todos <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="divide-y divide-line">
                {jobs.slice(0, 6).map((job) => (
                  <div key={job.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-mono text-muted">#{job.id}</span>
                        <span className="text-sm font-medium text-ink truncate">{job.title}</span>
                      </div>
                      <p className="text-xs text-muted mt-0.5 truncate">
                        {job.condoName} · {job.providerName} · <span className="text-ink-soft tabular-nums">{formatBRL(job.agreedPrice)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusPill job={job} />
                      {job.status === 'aguardando_vistoria' && <ReleaseButton job={job} />}
                    </div>
                  </div>
                ))}
                {jobs.length === 0 && <p className="py-6 text-center text-sm text-muted">Nenhum pedido ainda.</p>}
              </div>
            </div>

            <div className={`${card} space-y-4`}>
              <div className="flex items-center justify-between pb-3 border-b border-line">
                <h3 className="text-base font-semibold text-ink">Prestadores</h3>
                <button
                  onClick={() => goTo('providers')}
                  className="text-xs font-semibold text-brand-ink hover:underline cursor-pointer flex items-center gap-1"
                >
                  Ver todos <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-line">
                {allProviders.slice(0, 4).map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{p.tradeName}</p>
                      <p className="text-xs text-muted truncate">{p.categories[0]}</p>
                    </div>
                    <span className="flex items-center gap-1 text-sm text-ink-soft shrink-0">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      {p.rating.toFixed(1).replace('.', ',')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'escrow' && (
          <div className={`${card} space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-line">
              <div>
                <h3 className="text-base font-semibold text-ink">Pagamentos em garantia</h3>
                <p className="text-sm text-muted">
                  O pagamento do condomínio fica guardado até o síndico validar o serviço.
                </p>
              </div>
              <span className="px-3 py-1.5 bg-subtle text-ink-soft border border-line rounded-lg text-sm tabular-nums whitespace-nowrap">
                Em garantia: <strong className="text-ink">{formatBRL(inEscrow)}</strong>
              </span>
            </div>

            <div className="overflow-x-auto -mx-5 sm:mx-0">
              <table className="w-full text-left text-sm min-w-[720px]">
                <thead className="bg-subtle text-muted text-xs">
                  <tr>
                    <th className="p-3 font-medium">Pedido</th>
                    <th className="p-3 font-medium">Condomínio</th>
                    <th className="p-3 font-medium">Prestador</th>
                    <th className="p-3 font-medium">Valor</th>
                    <th className="p-3 font-medium">Situação</th>
                    <th className="p-3 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {jobs.map((job) => (
                    <tr key={job.id} className="hover:bg-subtle transition-colors">
                      <td className="p-3 font-mono text-xs text-muted">#{job.id}</td>
                      <td className="p-3 text-ink">{job.condoName}</td>
                      <td className="p-3 text-ink-soft">{job.providerName}</td>
                      <td className="p-3 text-ink tabular-nums whitespace-nowrap">{formatBRL(job.agreedPrice)}</td>
                      <td className="p-3"><EscrowPill job={job} /></td>
                      <td className="p-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEscrowModalJobId(job.id)}
                            className="px-3 py-1.5 bg-surface hover:bg-hover text-ink-soft border border-line rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Detalhes
                          </button>
                          {canRelease(job) ? (
                            <ReleaseButton job={job} />
                          ) : job.escrowPayment.status === 'liberado_ao_prestador' ? (
                            <span className="text-xs text-muted whitespace-nowrap">Repasse concluído</span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'jobs' && (
          <div className={`${card} space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-line">
              <div>
                <h3 className="text-base font-semibold text-ink">Todos os pedidos</h3>
                <p className="text-sm text-muted">{filteredJobs.length} de {jobs.length} pedido(s)</p>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar pedido, condomínio ou prestador"
                  className="pl-8 pr-3 py-2 text-sm bg-surface border border-line rounded-lg focus:outline-none focus:border-brand w-full sm:w-72 text-ink placeholder:text-faint"
                />
              </div>
            </div>

            <div className="space-y-3">
              {filteredJobs.map((job) => (
                <div
                  key={job.id}
                  className="p-4 rounded-xl border border-line flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono text-muted">#{job.id}</span>
                      <h4 className="text-sm font-semibold text-ink">{job.title}</h4>
                    </div>
                    <p className="text-sm text-ink-soft leading-relaxed line-clamp-2 whitespace-pre-line">{job.description}</p>
                    <p className="text-xs text-muted">
                      {job.condoName} · {job.providerName} ·{' '}
                      <span className="text-ink-soft tabular-nums">{formatBRL(job.agreedPrice)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusPill job={job} />
                    {job.status === 'aguardando_vistoria' && <ReleaseButton job={job} />}
                  </div>
                </div>
              ))}
              {filteredJobs.length === 0 && (
                <p className="py-8 text-center text-sm text-muted">Nenhum pedido encontrado.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'providers' && (
          <div className={`${card} space-y-4`}>
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <div>
                <h3 className="text-base font-semibold text-ink">Prestadores cadastrados</h3>
                <p className="text-sm text-muted">Empresas técnicas com registro, documentos e avaliações.</p>
              </div>
              <span className="text-sm text-muted whitespace-nowrap">{allProviders.length} empresas</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allProviders.map((p) => (
                <div key={p.id} className="p-4 rounded-xl border border-line space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-ink">{p.tradeName}</h4>
                      <p className="text-xs text-muted">{p.companyName}</p>
                    </div>
                    {p.verifiedBadges?.creaOrCft && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                        Verificado
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-line text-muted">
                    <div>Área: <span className="text-ink-soft">{p.categories[0]}</span></div>
                    <div>Cidade: <span className="text-ink-soft">{p.city} - {p.state}</span></div>
                    <div className="flex items-center gap-1">
                      Avaliação:
                      <span className="text-ink-soft flex items-center gap-0.5">
                        <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                        {p.rating.toFixed(1).replace('.', ',')}
                      </span>
                    </div>
                    <div>Serviços: <span className="text-ink-soft">{p.completedJobsCount}</span></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'condos' && (
          <div className={`${card} space-y-4`}>
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <div>
                <h3 className="text-base font-semibold text-ink">Condomínios</h3>
                <p className="text-sm text-muted">Condomínios e síndicos que usam a plataforma.</p>
              </div>
              <span className="text-sm text-muted whitespace-nowrap">{allContractors.length} condomínios</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allContractors.map((c) => (
                <div key={c.id} className="p-4 rounded-xl border border-line space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-ink">{c.condoName}</h4>
                      <p className="text-xs text-muted">
                        {c.position}: <span className="text-ink-soft">{c.name}</span>
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">{c.condoAddress}</p>
                  <div className="pt-2 border-t border-line flex items-center justify-between text-xs text-muted gap-2 flex-wrap">
                    <span>{c.condoUnits} unidades</span>
                    {c.document && <span className="font-mono">CNPJ {c.document}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'gateway' && <GatewayPanel jobs={jobs} />}

        {activeTab === 'verifications' && <VerificationQueue />}

        {activeTab === 'disputes' && <DisputesPanel />}
      </div>

      {escrowModalJob && (
        <EscrowDetailsModal
          isOpen={!!escrowModalJob}
          onClose={() => setEscrowModalJobId(null)}
          job={escrowModalJob}
          onStatusUpdated={(msg?: string) => {
            if (msg) toast.success(msg);
          }}
        />
      )}
    </div>
  );
};

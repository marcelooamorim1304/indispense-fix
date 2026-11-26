import React from 'react';
import { useApp } from '../../context/AppContext';
import { ProviderUser } from '../../types';
import { ServicesManager } from './ServicesManager';
import { AvailabilityManager } from './AvailabilityManager';
import { RequestsManager, PROVIDER_PENDING_STATUSES, PROVIDER_ACTIVE_STATUSES } from './RequestsManager';
import { FinancialEscrowView } from './FinancialEscrowView';
import { ShieldCheck, Star } from 'lucide-react';
import { motion } from 'motion/react';
import { providerWallet } from '../../lib/escrow';
import { VerificationStatusView } from './VerificationStatusView';

interface ProviderDashboardProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
}

const formatBRL = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

export const ProviderDashboard: React.FC<ProviderDashboardProps> = ({ currentTab, onTabChange }) => {
  const { currentUser, jobs, allProviders } = useApp();
  // dados sempre do store (a decisão do admin atualiza na hora, mesmo com a sessão aberta)
  const provider = (allProviders.find(p => p.id === currentUser?.id) ?? currentUser) as ProviderUser;

  const providerJobs = jobs.filter((j) => j.providerId === provider?.id);

  // cadastro novo ainda não aprovado: só a tela de acompanhamento da verificação (sem chamados)
  if (provider?.verificationStatus && provider.verificationStatus !== 'aprovado') {
    return <VerificationStatusView provider={provider} />;
  }
  const pendingCount = providerJobs.filter((j) => PROVIDER_PENDING_STATUSES.includes(j.status)).length;
  const activeCount = providerJobs.filter((j) => PROVIDER_ACTIVE_STATUSES.includes(j.status)).length;

  const wallet = providerWallet(providerJobs);

  // recém-aprovado pela fila de verificação e ainda sem serviços concluídos
  const justApproved = provider?.verificationStatus === 'aprovado' && (provider.completedJobsCount ?? 0) === 0;

  const metricClass =
    'p-4 rounded-xl bg-surface border border-line text-left transition-all hover:border-line-strong hover:shadow-sm cursor-pointer';

  return (
    <div className="space-y-6">
      <div className="bg-surface rounded-2xl p-6 sm:p-8 border border-line shadow-xs">
        <div className="min-w-0">
          <p className="text-sm text-muted">Painel do prestador</p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-ink tracking-tight mt-1">
            {provider?.tradeName || 'Sua empresa'}
          </h1>
          <div className="text-sm text-muted mt-2 flex items-center gap-2 flex-wrap">
            <span>{provider?.companyName}</span>
            {provider?.verifiedBadges?.creaOrCft && (
              <motion.span
                initial={justApproved ? { scale: 0.6, opacity: 0 } : false}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.3 }}
                className="inline-flex items-center gap-1 text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md text-xs font-medium border border-emerald-200"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Cadastro verificado
              </motion.span>
            )}
          </div>
          {justApproved && (
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900"
            >
              Parabéns! Seu cadastro foi aprovado. A partir de agora você recebe chamados de {provider.categories.length > 1 ? 'suas especialidades' : 'sua especialidade'} — o primeiro já está esperando abaixo.
            </motion.p>
          )}
        </div>

        <div className="mt-6 pt-6 border-t border-line grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button type="button" onClick={() => onTabChange('requests')} className={metricClass}>
            <span className="text-xs text-muted block">Novos chamados</span>
            <span className="text-xl font-semibold text-ink mt-1 block">{pendingCount}</span>
            <span className="text-xs text-muted mt-0.5 block">{activeCount} em andamento</span>
          </button>

          <button type="button" onClick={() => onTabChange('financial')} className={metricClass}>
            <span className="text-xs text-muted block">A receber (em custódia)</span>
            <span className="text-xl font-semibold text-ink mt-1 block tabular-nums">{formatBRL(wallet.toReceive)}</span>
            <span className="text-xs text-muted mt-0.5 block">Liberado após a aprovação</span>
          </button>

          <button type="button" onClick={() => onTabChange('financial')} className={metricClass}>
            <span className="text-xs text-muted block">Disponível</span>
            <span className="text-xl font-semibold text-emerald-700 mt-1 block tabular-nums">{formatBRL(wallet.available)}</span>
            <span className="text-xs text-muted mt-0.5 block">Já recebido: {formatBRL(wallet.received)}</span>
          </button>

          <div className="p-4 rounded-xl bg-surface border border-line">
            <span className="text-xs text-muted block">Avaliação</span>
            <span className="text-xl font-semibold text-ink mt-1 flex items-center gap-1.5">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              {provider?.reviewCount ? (
                <>
                  {(provider.rating ?? 5).toFixed(1).replace('.', ',')}
                  <span className="text-sm font-normal text-muted whitespace-nowrap">({provider.reviewCount} avaliações)</span>
                </>
              ) : (
                <span className="text-base">Novo na plataforma</span>
              )}
            </span>
            <span className="text-xs text-muted mt-0.5 block">{provider?.completedJobsCount || 0} serviços entregues</span>
          </div>
        </div>
      </div>

      <div key={currentTab} className="anim-pop">
        {currentTab === 'services' ? (
          <ServicesManager />
        ) : currentTab === 'schedule' ? (
          <AvailabilityManager />
        ) : currentTab === 'financial' ? (
          <FinancialEscrowView />
        ) : (
          <RequestsManager />
        )}
      </div>
    </div>
  );
};

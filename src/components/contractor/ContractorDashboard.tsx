import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { SmartTriageSearchBar } from '../common/SmartTriageSearchBar';
import { QuickOrderModal, ServicePreset } from '../customer/QuickOrderModal';
import { OrderTrackingView } from '../customer/OrderTrackingView';
import { ContractorJobsList } from './ContractorJobsList';
import { Reveal, CountUp } from '../common/motion';
import {
  Zap, Droplets, Wind, Key, Paintbrush, Flame, ArrowUpDown, ArrowRight,
  Search, LayoutGrid, ChevronRight, ShieldCheck,
} from 'lucide-react';
import { ContractJob } from '../../types';
import { getStatusPedido } from '../../data/status';

interface ContractorDashboardProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
}

import { COMPLETE_MARKET_SERVICES, CUSTOMER_SERVICES, type CategoryKey, type ManagedServiceItem } from '../../data/catalog';
export { COMPLETE_MARKET_SERVICES, CUSTOMER_SERVICES, type ManagedServiceItem };

/** Triagem por IA devolve uma especialidade; aqui vira o serviço mais provável do catálogo */
const TRIAGE_TO_SERVICE: Record<string, string> = {
  'srv-eletrica': 'eletrica-disjuntores',
  'srv-hidraulica': 'hidraulica-boia-barrilete',
  'srv-incendio': 'avcb-luzes-emergencia',
  'srv-cftv': 'portao-manutencao-preventiva',
  'srv-civil': 'civil-vedacao-silicone',
  'srv-climatizacao': 'ar-carga-gas-r410a',
  'srv-elevadores': 'elevador-vistoria',
};

const ICONS: Record<string, { icon: React.ElementType; tone: string }> = {
  Zap: { icon: Zap, tone: 'bg-amber-50 text-amber-600' },
  Droplets: { icon: Droplets, tone: 'bg-sky-50 text-sky-600' },
  Wind: { icon: Wind, tone: 'bg-cyan-50 text-cyan-600' },
  Key: { icon: Key, tone: 'bg-emerald-50 text-emerald-600' },
  Paintbrush: { icon: Paintbrush, tone: 'bg-violet-50 text-violet-600' },
  Flame: { icon: Flame, tone: 'bg-rose-50 text-rose-600' },
  ArrowUpDown: { icon: ArrowUpDown, tone: 'bg-slate-100 text-slate-600' },
};

const CATEGORIES: Array<{ id: CategoryKey | 'todos'; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'eletrica', label: 'Elétrica' },
  { id: 'hidraulica', label: 'Hidráulica' },
  { id: 'ar', label: 'Ar-condicionado' },
  { id: 'portoes', label: 'Portões e interfone' },
  { id: 'elevador', label: 'Elevador' },
  { id: 'civil', label: 'Pintura e reparos' },
  { id: 'avcb', label: 'Segurança e incêndio' },
];

type PriceFilter = 'all' | 'ate150' | '150a300' | 'acima300';
const PRICE_FILTERS: Array<{ id: PriceFilter; label: string }> = [
  { id: 'all', label: 'Qualquer preço' },
  { id: 'ate150', label: 'Até R$ 150' },
  { id: '150a300', label: 'R$ 150 a R$ 300' },
  { id: 'acima300', label: 'Acima de R$ 300' },
];

const ACTIVE_STATUSES = ['triagem_indispense', 'solicitado', 'em_negociacao', 'agendado', 'tecnico_a_caminho', 'em_execucao', 'aguardando_vistoria'];

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

export const ContractorDashboard: React.FC<ContractorDashboardProps> = ({ currentTab, onTabChange }) => {
  const { currentUser, jobs, trackedJobId, setTrackedJobId, switchDemoView } = useApp();

  const [selectedService, setSelectedService] = useState<ServicePreset | null>(null);
  const [triageProblemText, setTriageProblemText] = useState('');
  const [triageUrgency, setTriageUrgency] = useState<'baixa' | 'normal' | 'alta' | 'emergencial'>('normal');

  const [category, setCategory] = useState<CategoryKey | 'todos'>('todos');
  const [price, setPrice] = useState<PriceFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Skeleton curto ao trocar filtro/busca
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setLoading(true);
    const t = window.setTimeout(() => setLoading(false), 320);
    return () => window.clearTimeout(t);
  }, [category, price, searchTerm]);

  const myJobs = jobs.filter(j => (currentUser ? j.contractorId === currentUser.id : true));
  const activeJob: ContractJob | undefined = myJobs.find(j => ACTIVE_STATUSES.includes(j.status));

  const filtered = useMemo(() => {
    const q = normalize(searchTerm.trim());
    return COMPLETE_MARKET_SERVICES.filter(s => {
      if (category !== 'todos' && s.categoryKey !== category) return false;
      if (price === 'ate150' && s.basePrice > 150) return false;
      if (price === '150a300' && (s.basePrice <= 150 || s.basePrice > 300)) return false;
      if (price === 'acima300' && s.basePrice <= 300) return false;
      if (q) {
        const hay = normalize([s.title, s.shortDesc, ...s.tags].join(' '));
        if (!q.split(/\s+/).every(w => hay.includes(w))) return false;
      }
      return true;
    });
  }, [category, price, searchTerm]);

  const resetFilters = () => { setCategory('todos'); setPrice('all'); setSearchTerm(''); };

  const handleSelectServiceFromTriage = (
    serviceId: string,
    description: string,
    urgency: 'baixa' | 'normal' | 'alta' | 'emergencial'
  ) => {
    const id = TRIAGE_TO_SERVICE[serviceId] ?? serviceId;
    const matched = COMPLETE_MARKET_SERVICES.find(s => s.id === id) ?? COMPLETE_MARKET_SERVICES[0];
    setTriageProblemText(description);
    setTriageUrgency(urgency);
    setSelectedService(matched);
  };

  const openService = (s: ServicePreset) => {
    setTriageProblemText('');
    setTriageUrgency('normal');
    setSelectedService(s);
  };

  const handleOrderSuccess = (jobId: string) => {
    // 1º fecha o modal; a troca de tela vem no frame seguinte (divide o trabalho e evita "congelar"
    // a aba em máquinas lentas)
    setSelectedService(null);
    setTrackedJobId(jobId);
    requestAnimationFrame(() => onTabChange('tracking'));
  };

  const orderModal = selectedService && (
    <QuickOrderModal
      isOpen
      onClose={() => setSelectedService(null)}
      service={selectedService}
      initialDescription={triageProblemText}
      initialUrgency={triageUrgency}
      onOrderSuccess={handleOrderSuccess}
    />
  );

  if (currentTab === 'tracking') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <OrderTrackingView
          selectedJobId={trackedJobId}
          onBackToHome={() => onTabChange('search')}
          onGoToHistory={() => onTabChange('jobs')}
          onViewAsProvider={(jobId) => switchDemoView('provider', jobId)}
        />
      </div>
    );
  }

  if (currentTab === 'jobs') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <ContractorJobsList onTrack={id => { setTrackedJobId(id); onTabChange('tracking'); }} />
      </div>
    );
  }

  const firstName = currentUser?.name.split(' ')[0];

  return (
    <div className="pb-8">
      {/* Topo + busca */}
      <section className="bg-surface border-b border-line">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-10 text-center">
          {firstName && <p className="text-sm text-muted mb-2">Olá, {firstName}</p>}
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink">
            Qual manutenção você precisa hoje?
          </h1>
          <p className="mt-3 text-base text-muted max-w-xl mx-auto">
            Descreva o problema ou escolha um serviço abaixo. O pagamento só é liberado ao técnico depois que você aprova o serviço.
          </p>
          <div className="mt-7 text-left">
            <SmartTriageSearchBar onSelectService={handleSelectServiceFromTriage} />
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10 mt-8">
        {/* Pedido em andamento */}
        {activeJob && (
          <Reveal>
            <button
              type="button"
              onClick={() => { setTrackedJobId(activeJob.id); onTabChange('tracking'); }}
              className="w-full text-left bg-surface rounded-2xl border border-line p-5 shadow-sm hover:shadow-md hover:border-line-strong transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center gap-4"
            >
              <span className="relative flex h-3 w-3 shrink-0 self-start sm:self-center mt-1 sm:mt-0">
                <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 animate-ping" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm text-muted">Pedido em andamento · {getStatusPedido(activeJob, 'sindico').label}</span>
                <span className="block text-base font-semibold text-ink mt-0.5 truncate">{activeJob.title}</span>
              </span>
              <span className="flex items-center gap-1 text-sm font-semibold text-brand-ink shrink-0">
                Acompanhar <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          </Reveal>
        )}

        {/* Números */}
        <Reveal>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-line rounded-2xl overflow-hidden border border-line">
            {[
              { value: <CountUp to={1248} />, label: 'chamados atendidos' },
              { value: <CountUp to={86} />, label: 'técnicos homologados' },
              { value: <CountUp to={4.8} decimals={1} />, label: 'avaliação média' },
              { value: <CountUp to={38} suffix=" min" />, label: 'tempo médio de resposta' },
            ].map(stat => (
              <div key={stat.label} className="bg-surface px-5 py-5">
                <div className="text-2xl sm:text-3xl font-bold text-ink">{stat.value}</div>
                <div className="text-sm text-muted mt-1">{stat.label}</div>
              </div>
            ))}
          </div>
        </Reveal>

        {/* Catálogo */}
        <section className="space-y-5" aria-labelledby="catalogo">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 id="catalogo" className="text-xl sm:text-2xl font-bold text-ink">Serviços</h2>
              <p className="text-sm text-muted mt-1">Preço de referência. O valor final aparece antes de você pagar.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-faint absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Filtrar serviços"
                  aria-label="Filtrar serviços"
                  className="w-full pl-9 pr-3 py-2.5 bg-surface rounded-lg border border-line text-sm text-ink placeholder:text-faint focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 transition"
                />
              </div>
              <select
                value={price}
                onChange={e => setPrice(e.target.value as PriceFilter)}
                aria-label="Faixa de preço"
                className="w-full sm:w-auto px-3 py-2.5 bg-surface border border-line rounded-lg text-sm text-ink-soft focus:outline-none focus:border-brand cursor-pointer"
              >
                {PRICE_FILTERS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>
          </div>

          <div>
            <div className="flex gap-2 overflow-x-auto scrollbar-none -mx-4 px-4 lg:mx-0 lg:px-0 lg:flex-wrap" role="tablist" aria-label="Categorias">
              {CATEGORIES.map(c => {
                const active = category === c.id;
                return (
                  <button
                    key={c.id}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(c.id)}
                    className={`px-3.5 py-2 rounded-full text-sm whitespace-nowrap transition-colors cursor-pointer border ${
                      active ? 'bg-ink text-white border-ink' : 'bg-surface text-ink-soft border-line hover:border-line-strong'
                    }`}
                  >
                    {c.id === 'todos' && <LayoutGrid className="w-3.5 h-3.5 inline -mt-0.5 mr-1.5" />}
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true" aria-label="Carregando serviços">
              {Array.from({ length: Math.min(6, Math.max(3, filtered.length)) }).map((_, i) => (
                <div key={i} className="bg-surface rounded-2xl border border-line p-5 space-y-3">
                  <div className="skeleton w-10 h-10" />
                  <div className="skeleton h-4 w-3/4" />
                  <div className="skeleton h-3 w-full" />
                  <div className="skeleton h-3 w-1/2" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-surface rounded-2xl p-10 text-center border border-line anim-fade">
              <p className="text-base font-semibold text-ink">Nenhum serviço encontrado</p>
              <p className="text-sm text-muted mt-1">Tente outra palavra ou descreva o problema na busca do topo.</p>
              <button onClick={resetFilters} className="mt-4 px-4 py-2 bg-surface border border-line hover:bg-subtle text-ink text-sm font-medium rounded-lg cursor-pointer">
                Limpar filtros
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((s, i) => {
                const { icon: Icon, tone } = ICONS[s.iconName] ?? ICONS.Zap;
                return (
                  <Reveal key={s.id} delay={Math.min(i, 5) * 0.04}>
                    <article className="h-full bg-surface rounded-2xl border border-line p-5 flex flex-col shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:shadow-md hover:-translate-y-0.5 hover:border-line-strong transition-all duration-200">
                      <div className="flex items-start justify-between gap-3">
                        <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${tone}`}>
                          <Icon className="w-5 h-5" />
                        </span>
                        <span className="text-right">
                          <span className="block text-xs text-muted">a partir de</span>
                          <span className="block text-lg font-semibold text-ink tabular-nums">{brl(s.basePrice)}</span>
                        </span>
                      </div>
                      <h3 className="mt-4 text-base font-semibold text-ink leading-snug">{s.title}</h3>
                      <p className="mt-1 text-sm text-muted leading-relaxed flex-1">{s.shortDesc}</p>
                      <div className="mt-4 pt-4 border-t border-line flex items-center justify-between gap-3">
                        <span className="text-xs text-muted flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" /> {s.warranty}
                        </span>
                        <button
                          type="button"
                          onClick={() => openService(s)}
                          className="px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold text-sm flex items-center gap-1 transition-colors cursor-pointer"
                          aria-label={`Solicitar ${s.title}`}
                        >
                          Solicitar <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {orderModal}
    </div>
  );
};

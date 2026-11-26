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

interface ContractorDashboardProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
}

type CategoryKey = 'eletrica' | 'hidraulica' | 'ar' | 'portoes' | 'civil' | 'avcb' | 'elevador';

export interface ManagedServiceItem extends ServicePreset {
  categoryKey: CategoryKey;
  warranty: string;
  tags: string[];
}

// Catálogo: a vitrine fala a língua do síndico; o detalhe técnico aparece no pedido.
export const COMPLETE_MARKET_SERVICES: ManagedServiceItem[] = [
  // Elétrica
  {
    id: 'eletrica-disjuntores', title: 'Troca de disjuntor', category: 'Elétrica Predial & QGBT', categoryKey: 'eletrica',
    shortDesc: 'Disjuntor desarmando ou queimado no quadro de luz.',
    details: 'Substituição e dimensionamento de disjuntores termomagnéticos e DR no quadro de força.',
    basePrice: 120, iconName: 'Zap', warranty: 'Garantia de 90 dias',
    tags: ['disjuntor', 'desarmando', 'quadro', 'curto', 'dr', 'eletricista', 'fase', 'tomada', 'luz'],
  },
  {
    id: 'eletrica-qgbt', title: 'Revisão do quadro geral de energia', category: 'Elétrica Predial & QGBT', categoryKey: 'eletrica',
    shortDesc: 'Revisão preventiva do quadro principal, com laudo.',
    details: 'Reaperto, termografia preventiva e balanceamento de fases no QGBT. Inclui laudo técnico.',
    basePrice: 280, iconName: 'Zap', warranty: 'Garantia de 180 dias',
    tags: ['qgbt', 'barramento', 'termografia', 'aquecimento', 'painel', 'força', 'quadro', 'laudo'],
  },
  {
    id: 'eletrica-lampadas-led', title: 'Troca de lâmpadas em garagem e escadas', category: 'Elétrica Predial & QGBT', categoryKey: 'eletrica',
    shortDesc: 'Lâmpadas queimadas ou piscando nas áreas comuns.',
    details: 'Troca de tubulares LED T8, reatores e sensores de presença em corredores e garagens.',
    basePrice: 90, iconName: 'Zap', warranty: 'Garantia de 90 dias',
    tags: ['lampada', 'led', 'tubular', 'garagem', 'escada', 'corredor', 'iluminacao', 'piscando'],
  },
  // Hidráulica
  {
    id: 'hidraulica-prumada-coluna', title: 'Desentupimento de coluna de esgoto', category: 'Hidráulica, Barriletes & Bombas de Recalque', categoryKey: 'hidraulica',
    shortDesc: 'Ralo voltando ou esgoto entupido em vários andares.',
    details: 'Desobstrução com máquina rotativa (K-50/K-500) em colunas prediais de esgoto e águas pluviais.',
    basePrice: 350, iconName: 'Droplets', warranty: 'Garantia de 90 dias',
    tags: ['prumada', 'coluna', 'desentupimento', 'esgoto', 'ralo', 'entupido', 'entupimento'],
  },
  {
    id: 'hidraulica-boia-barrilete', title: 'Conserto da boia da caixa d’água', category: 'Hidráulica, Barriletes & Bombas de Recalque', categoryKey: 'hidraulica',
    shortDesc: 'Caixa d’água transbordando ou sem encher.',
    details: 'Troca de torneira de boia mecânica/magnética e reparo no barrilete das caixas.',
    basePrice: 180, iconName: 'Droplets', warranty: 'Garantia de 90 dias',
    tags: ['boia', 'barrilete', 'caixa dagua', 'caixa d agua', 'transbordando', 'registro', 'valvula', 'agua'],
  },
  {
    id: 'hidraulica-valvula-descarga', title: 'Conserto de descarga vazando', category: 'Hidráulica, Barriletes & Bombas de Recalque', categoryKey: 'hidraulica',
    shortDesc: 'Água correndo sem parar no vaso sanitário.',
    details: 'Troca de reparo, mola e vedação em válvulas Hydra Max, Duo e Docol.',
    basePrice: 140, iconName: 'Droplets', warranty: 'Garantia de 90 dias',
    tags: ['hydra', 'docol', 'descarga', 'vazamento', 'vaso', 'agua correndo', 'vazando'],
  },
  // Ar-condicionado
  {
    id: 'ar-higienizacao-split', title: 'Limpeza de ar-condicionado', category: 'Climatização & PMOC', categoryKey: 'ar',
    shortDesc: 'Para portaria, academia ou salão. Inclui relatório.',
    details: 'Limpeza química com bactericida aprovado pela Anvisa na evaporadora e na turbina.',
    basePrice: 160, iconName: 'Wind', warranty: 'Garantia de 60 dias',
    tags: ['higienizacao', 'limpeza', 'split', 'portaria', 'academia', 'ar', 'filtro', 'mofo'],
  },
  {
    id: 'ar-carga-gas-r410a', title: 'Ar-condicionado que não gela', category: 'Climatização & PMOC', categoryKey: 'ar',
    shortDesc: 'Teste de vazamento e recarga de gás.',
    details: 'Vácuo, teste de estanqueidade e recarga de gás R410A pesada na balança.',
    basePrice: 250, iconName: 'Wind', warranty: 'Garantia de 90 dias',
    tags: ['gas', 'r410a', 'nao gela', 'não gela', 'ar condicionado', 'quente'],
  },
  {
    id: 'ar-instalacao-split-12000', title: 'Instalação de ar-condicionado', category: 'Climatização & PMOC', categoryKey: 'ar',
    shortDesc: 'Instalação completa de split de até 12.000 BTUs.',
    details: 'Tubulação de cobre isolada, suporte externo, vácuo e teste do dreno.',
    basePrice: 480, iconName: 'Wind', warranty: 'Garantia de 1 ano',
    tags: ['instalacao', 'split', 'inverter', '12000', 'btu', 'ar novo'],
  },
  // Portões e interfone
  {
    id: 'portao-manutencao-preventiva', title: 'Manutenção do portão da garagem', category: 'Portões & Automatização', categoryKey: 'portoes',
    shortDesc: 'Portão travando, lento ou fazendo barulho.',
    details: 'Ajuste de embreagem e fim de curso, lubrificação da cremalheira e teste da fotocélula.',
    basePrice: 220, iconName: 'Key', warranty: 'Garantia de 90 dias',
    tags: ['portao', 'portão', 'motor', 'travou', 'travado', 'garagem', 'nao fecha', 'controle'],
  },
  {
    id: 'portao-molas-corta-fogo', title: 'Ajuste de porta corta-fogo', category: 'Portões & Automatização', categoryKey: 'portoes',
    shortDesc: 'Porta batendo forte ou não fechando sozinha.',
    details: 'Regulagem da mola aérea e da velocidade de fechamento, conforme exigência do AVCB.',
    basePrice: 130, iconName: 'Key', warranty: 'Garantia de 90 dias',
    tags: ['mola', 'corta fogo', 'porta', 'batendo', 'escada'],
  },
  {
    id: 'portao-troca-interfone', title: 'Troca de interfone', category: 'Portões & Automatização', categoryKey: 'portoes',
    shortDesc: 'Interfone mudo ou sem chamar, no apartamento ou na portaria.',
    details: 'Troca do monofone, teste de ramal, tom de discagem e campainha.',
    basePrice: 150, iconName: 'Key', warranty: 'Garantia de 90 dias',
    tags: ['interfone', 'ramal', 'mudo', 'campainha', 'portaria', 'camera', 'cftv'],
  },
  // Elevador
  {
    id: 'elevador-vistoria', title: 'Vistoria independente de elevador', category: 'Manutenção e Auditoria de Elevadores', categoryKey: 'elevador',
    shortDesc: 'Segunda opinião sobre o elevador e o orçamento da conservadora.',
    details: 'Inspeção técnica independente da casa de máquinas, cabos e portas, com relatório para assembleia.',
    basePrice: 380, iconName: 'ArrowUpDown', warranty: 'Relatório técnico incluso',
    tags: ['elevador', 'parado', 'barulho', 'conservadora', 'desnivelado', 'porta do elevador'],
  },
  // Pintura e reparos
  {
    id: 'civil-retoque-pintura', title: 'Retoque de pintura', category: 'Restauração de Fachadas & Impermeabilização', categoryKey: 'civil',
    shortDesc: 'Paredes do hall e da garagem descascando ou manchadas.',
    details: 'Massa acrílica, lixamento e pintura com tinta acrílica lavável.',
    basePrice: 320, iconName: 'Paintbrush', warranty: 'Garantia de 90 dias',
    tags: ['pintura', 'retoque', 'hall', 'garagem', 'tinta', 'parede', 'descascando'],
  },
  {
    id: 'civil-pisos-soltos', title: 'Conserto de piso solto', category: 'Restauração de Fachadas & Impermeabilização', categoryKey: 'civil',
    shortDesc: 'Pisos soltos ou ocos nas áreas comuns.',
    details: 'Remoção, regularização com argamassa AC-III e rejunte impermeável.',
    basePrice: 290, iconName: 'Paintbrush', warranty: 'Garantia de 180 dias',
    tags: ['piso', 'solto', 'oco', 'ceramica', 'porcelanato', 'calcada'],
  },
  {
    id: 'civil-vedacao-silicone', title: 'Vedação contra infiltração em janelas', category: 'Restauração de Fachadas & Impermeabilização', categoryKey: 'civil',
    shortDesc: 'Água da chuva entrando pelas janelas ou juntas.',
    details: 'Aplicação de selante PU 40 em caixilhos e juntas de dilatação.',
    basePrice: 210, iconName: 'Paintbrush', warranty: 'Garantia de 1 ano',
    tags: ['silicone', 'vedacao', 'janela', 'infiltracao', 'infiltração', 'chuva', 'rachadura', 'trinca'],
  },
  // Segurança e incêndio
  {
    id: 'avcb-extintores-lote', title: 'Recarga de extintores', category: 'Prevenção de Incêndio (AVCB & SPDA)', categoryKey: 'avcb',
    shortDesc: 'Lote de até 10 extintores, com selo do Inmetro.',
    details: 'Recarga com pó ABC, teste hidrostático do cilindro e selo Inmetro.',
    basePrice: 450, iconName: 'Flame', warranty: 'Selo válido por 1 ano',
    tags: ['extintor', 'recarga', 'inmetro', 'avcb', 'bombeiros', 'vencido'],
  },
  {
    id: 'avcb-luzes-emergencia', title: 'Luzes de emergência', category: 'Prevenção de Incêndio (AVCB & SPDA)', categoryKey: 'avcb',
    shortDesc: 'Troca e teste das luzes de emergência das rotas de fuga.',
    details: 'Substituição de blocos autônomos de LED e teste de baterias nas rotas de fuga.',
    basePrice: 190, iconName: 'Flame', warranty: 'Garantia de 1 ano',
    tags: ['luz de emergencia', 'luz de emergência', 'emergencia', 'escada', 'rota de fuga', 'bateria', 'apagada'],
  },
  {
    id: 'avcb-spda-laudo', title: 'Laudo do para-raios', category: 'Prevenção de Incêndio (AVCB & SPDA)', categoryKey: 'avcb',
    shortDesc: 'Medição e laudo com ART, exigido para o AVCB.',
    details: 'Medição ôhmica com terrômetro calibrado (NBR 5419), vistoria de descidas e ART de engenheiro.',
    basePrice: 680, iconName: 'Flame', warranty: 'Laudo válido por 1 ano',
    tags: ['spda', 'para-raio', 'para-raios', 'laudo', 'art', 'aterramento', 'bombeiros'],
  },
];

export const CUSTOMER_SERVICES: ServicePreset[] = COMPLETE_MARKET_SERVICES;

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

const STATUS_TEXT: Record<string, string> = {
  triagem_indispense: 'Pedido recebido',
  solicitado: 'Pedido recebido',
  em_negociacao: 'Aguardando confirmação',
  agendado: 'Visita agendada',
  tecnico_a_caminho: 'Técnico a caminho',
  em_execucao: 'Serviço em andamento',
  aguardando_vistoria: 'Pronto para sua aprovação',
};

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
                <span className="block text-sm text-muted">Pedido em andamento · {STATUS_TEXT[activeJob.status]}</span>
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

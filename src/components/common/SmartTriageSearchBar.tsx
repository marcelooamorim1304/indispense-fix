import React, { useState, useEffect, useRef } from 'react';
import { 
  Search, 
  Sparkles, 
  Zap, 
  Droplets, 
  Flame, 
  Video, 
  Building2, 
  Wind, 
  ArrowUpDown, 
  AlertTriangle, 
  CheckCircle2, 
  ArrowRight, 
  X, 
  Loader2,
  Clock,
  ShieldCheck,
  Cpu
} from 'lucide-react';
import { triageBuildingProblem, TriageResult } from '../../services/aiTriageService';

interface SmartTriageSearchBarProps {
  onSelectService: (
    serviceId: string, 
    userProblemDescription: string, 
    urgency: 'baixa' | 'normal' | 'alta' | 'emergencial'
  ) => void;
  className?: string;
}

const PLACEHOLDER_EXAMPLES = [
  "tomada com faísca ou sem energia...",
  "vazamento de água na caixa d'água ou garagem...",
  "portão da garagem travado ou não fecha...",
  "bomba d'água fazendo barulho estranho...",
  "luz de emergência apagada ou AVCB...",
  "interfone mudo ou fechadura sem trava...",
  "desentupimento de ralo ou prumada predial...",
  "ar-condicionado da portaria pingando..."
];

const QUICK_CHIPS = [
  { label: 'Tomada com defeito', query: 'tomada quebrada ou com faísca' },
  { label: 'Vazamento de água', query: 'vazamento no teto ou cano' },
  { label: 'Portão travado', query: 'portão da garagem não fecha' },
  { label: 'Bomba com ruído', query: 'bomba de água fazendo barulho estranho' },
  { label: 'Luz de emergência', query: 'luz de emergência apagada' },
  { label: 'Desentupimento', query: 'prumada de esgoto entupida' }
];

export const SmartTriageSearchBar: React.FC<SmartTriageSearchBarProps> = ({
  onSelectService,
  className = ''
}) => {
  const [query, setQuery] = useState('');
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [triageResult, setTriageResult] = useState<TriageResult | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [fadePlaceholder, setFadePlaceholder] = useState(true);

  const containerRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ciclo dinâmico de placeholders a cada 3.5 segundos quando o input estiver vazio
  useEffect(() => {
    if (query.trim().length > 0) return;

    const interval = setInterval(() => {
      setFadePlaceholder(false);
      setTimeout(() => {
        setPlaceholderIndex((prev) => (prev + 1) % PLACEHOLDER_EXAMPLES.length);
        setFadePlaceholder(true);
      }, 200);
    }, 3500);

    return () => clearInterval(interval);
  }, [query]);

  // Fechar dropdown ao clicar fora
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Executa triagem quando o usuário digita (debounce de 300ms)
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!query || query.trim().length < 3) {
      setTriageResult(null);
      setIsAnalyzing(false);
      return;
    }

    setIsAnalyzing(true);
    debounceTimerRef.current = setTimeout(async () => {
      try {
        const result = await triageBuildingProblem(query);
        setTriageResult(result);
        setIsDropdownOpen(true);
      } catch (err) {
        console.error('Erro na triagem:', err);
      } finally {
        setIsAnalyzing(false);
      }
    }, 300);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [query]);

  const handleSelectQuickChip = (chipQuery: string) => {
    setQuery(chipQuery);
  };

  const handleClear = () => {
    setQuery('');
    setTriageResult(null);
    setIsDropdownOpen(false);
  };

  const handleConfirmOrder = () => {
    if (!triageResult) return;
    onSelectService(triageResult.serviceId, query, triageResult.urgency);
    setIsDropdownOpen(false);
  };

  // Ícones e paletas visuais por serviço
  const getCategoryDetails = (serviceId: string) => {
    switch (serviceId) {
      case 'srv-eletrica':
        return {
          icon: Zap,
          badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
          iconBg: 'bg-amber-500 text-white',
          accentBorder: 'border-amber-400',
          gradient: 'from-amber-500/10 to-amber-500/5',
          scopeTag: 'Norma NBR 5410 & Laudo ART'
        };
      case 'srv-hidraulica':
        return {
          icon: Droplets,
          badgeColor: 'bg-blue-100 text-blue-800 border-blue-300',
          iconBg: 'bg-blue-600 text-white',
          accentBorder: 'border-blue-400',
          gradient: 'from-blue-500/10 to-blue-500/5',
          scopeTag: 'Barriletes, Bombas & Estanqueidade'
        };
      case 'srv-incendio':
        return {
          icon: Flame,
          badgeColor: 'bg-rose-100 text-rose-800 border-rose-300',
          iconBg: 'bg-rose-600 text-white',
          accentBorder: 'border-rose-400',
          gradient: 'from-rose-500/10 to-rose-500/5',
          scopeTag: 'Conformidade AVCB / Bombeiros'
        };
      case 'srv-cftv':
        return {
          icon: Video,
          badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
          iconBg: 'bg-emerald-600 text-white',
          accentBorder: 'border-emerald-400',
          gradient: 'from-emerald-500/10 to-emerald-500/5',
          scopeTag: 'Motores Rápidos, CFTV & Acesso'
        };
      case 'srv-civil':
        return {
          icon: Building2,
          badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-300',
          iconBg: 'bg-indigo-600 text-white',
          accentBorder: 'border-indigo-400',
          gradient: 'from-indigo-500/10 to-indigo-500/5',
          scopeTag: 'Perícia Civil NBR 16280'
        };
      case 'srv-climatizacao':
        return {
          icon: Wind,
          badgeColor: 'bg-cyan-100 text-cyan-800 border-cyan-300',
          iconBg: 'bg-cyan-600 text-white',
          accentBorder: 'border-cyan-400',
          gradient: 'from-cyan-500/10 to-cyan-500/5',
          scopeTag: 'PMOC Conforme Lei 13.589/18'
        };
      case 'srv-elevadores':
        return {
          icon: ArrowUpDown,
          badgeColor: 'bg-purple-100 text-purple-800 border-purple-300',
          iconBg: 'bg-purple-600 text-white',
          accentBorder: 'border-purple-400',
          gradient: 'from-purple-500/10 to-purple-500/5',
          scopeTag: 'Auditoria Imparcial de Cabines & Freios'
        };
      default:
        return {
          icon: Building2,
          badgeColor: 'bg-slate-100 text-slate-800 border-slate-300',
          iconBg: 'bg-slate-700 text-white',
          accentBorder: 'border-slate-300',
          gradient: 'from-slate-500/10 to-slate-500/5',
          scopeTag: 'Serviço Predial Especializado'
        };
    }
  };

  const getUrgencyBadge = (urgency: string) => {
    switch (urgency) {
      case 'emergencial':
        return {
          label: 'Emergencial (Até 2h)',
          color: 'bg-red-500 text-white ring-2 ring-red-400/50 animate-pulse',
          desc: 'Risco iminente à edificação ou segurança dos moradores'
        };
      case 'alta':
        return {
          label: 'Urgência Alta (Até 4h)',
          color: 'bg-amber-500 text-white font-bold',
          desc: 'Interrupção parcial de serviços essenciais'
        };
      case 'normal':
        return {
          label: 'Atendimento Normal (24h úteis)',
          color: 'bg-blue-600 text-white font-medium',
          desc: 'Manutenção técnica preventiva ou corretiva programada'
        };
      default:
        return {
          label: 'Programado / Rotina',
          color: 'bg-slate-600 text-white font-medium',
          desc: 'Vistoria e adequação sem risco imediato'
        };
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full max-w-4xl mx-auto ${className}`}>
      
      {/* 1. BARRA DE BUSCA PRINCIPAL (E-COMMERCE / PROFISSIONAL TEMA ESCURO) */}
      <div className="relative group">
        <div className="relative flex items-center bg-surface rounded-2xl border border-line shadow-sm overflow-hidden focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/25 transition-all duration-200">
          
          {/* Ícone de Busca ou Loading */}
          <div className="pl-4 pr-3 flex items-center justify-center text-muted">
            {isAnalyzing ? (
              <Loader2 className="w-5 h-5 text-brand-ink animate-spin" />
            ) : (
              <Search className="w-5 h-5 text-muted group-focus-within:text-brand-ink transition-colors" />
            )}
          </div>

          {/* Campo de Texto com Placeholder Rotativo */}
          <div className="relative flex-1 py-3.5 sm:py-4">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && triageResult) {
                  setIsDropdownOpen(true);
                }
              }}
              onFocus={() => {
                if (triageResult) setIsDropdownOpen(true);
              }}
              className="w-full text-sm sm:text-base font-medium text-ink placeholder:text-transparent bg-transparent outline-none pr-3"
            />
            
            {/* Texto fantasma do placeholder dinâmico quando vazio */}
            {!query && (
              <div 
                className={`absolute inset-0 flex items-center pointer-events-none text-muted text-xs sm:text-sm font-normal overflow-hidden whitespace-nowrap pr-2 transition-opacity duration-200 [mask-image:linear-gradient(to_right,black_85%,transparent)] ${
                  fadePlaceholder ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <span>Ex: <strong className="text-ink-soft font-semibold">{PLACEHOLDER_EXAMPLES[placeholderIndex]}</strong></span>
              </div>
            )}
          </div>

          {/* Botão de Limpar */}
          {query && (
            <button
              type="button"
              onClick={handleClear}
              className="p-2 mr-1 text-muted hover:text-ink hover:bg-hover rounded-lg transition-colors cursor-pointer"
              title="Limpar pesquisa"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* Botão Buscar simples e direto */}
          <button
            type="button"
            onClick={() => {
              if (triageResult) {
                setIsDropdownOpen(true);
              }
            }}
            className="flex items-center gap-1.5 px-4 sm:px-5 py-2.5 mr-2 bg-brand hover:bg-brand-hover active:scale-95 text-white font-bold rounded-xl text-xs sm:text-sm transition-all cursor-pointer shadow-md"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Buscar</span>
          </button>

        </div>
      </div>

      {/* 2. Sugestões rápidas (quebram linha em vez de cortar) */}
      {!query && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
          <span className="text-xs text-muted whitespace-nowrap">
            Experimente:
          </span>
          {QUICK_CHIPS.map((chip, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSelectQuickChip(chip.query)}
              className="px-3 py-1 rounded-full bg-surface hover:bg-hover text-ink-soft hover:text-ink border border-line text-xs whitespace-nowrap transition-all duration-150 cursor-pointer active:scale-95"
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {/* 3. CARD DROPDOWN COM O RESULTADO DO DIAGNÓSTICO (TEMA ESCURO) */}
      {isDropdownOpen && triageResult && (
        <div className="absolute left-0 right-0 top-full mt-2.5 z-50 bg-surface rounded-2xl border border-line shadow-xl overflow-hidden transition-all duration-200 anim-pop">
          
          {/* Top Bar da Recomendação */}
          <div className="px-4 sm:px-5 py-3 bg-subtle border-b border-line flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-xs font-bold text-ink">
                Diagnóstico Técnico Identificado
              </span>
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold text-ink-soft bg-hover border border-line">
              <Clock className="w-3 h-3 text-brand-ink" />
              <span>Atendimento Centralizado</span>
            </div>
          </div>

          {/* Conteúdo Principal do Card */}
          {(() => {
            const catInfo = getCategoryDetails(triageResult.serviceId);
            const CatIcon = catInfo.icon;
            const urgencyBadge = getUrgencyBadge(triageResult.urgency);

            return (
              <div className="p-4 sm:p-5 space-y-4">
                
                {/* Linha do Serviço Sugerido + Urgência */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${catInfo.iconBg} shadow-md`}>
                      <CatIcon className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-bold text-muted">
                          Especialidade Recomendada
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-subtle text-ink-soft font-mono border border-line">
                          {catInfo.scopeTag}
                        </span>
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-ink leading-snug">
                        {triageResult.suggestedCategory}
                      </h3>
                    </div>
                  </div>

                  {/* Badge de Urgência */}
                  <div className="flex sm:flex-col items-start sm:items-end justify-between gap-1">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold shadow-xs ${urgencyBadge.color}`}>
                      {urgencyBadge.label}
                    </span>
                    <span className="text-[10px] text-muted hidden sm:block">
                      {urgencyBadge.desc}
                    </span>
                  </div>
                </div>

                {/* Caixa de Explicação Técnica Simples */}
                <div className="bg-subtle rounded-xl p-3.5 border border-line flex items-start gap-3">
                  <div className="p-1 rounded-lg bg-surface border border-line text-emerald-700 shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  </div>
                  <div className="text-xs sm:text-sm text-ink-soft leading-relaxed">
                    <strong className="text-ink font-semibold">Diagnóstico: </strong>
                    {triageResult.explanation}
                  </div>
                </div>

                {/* Banner de Garantia & Alocação */}
                <div className="flex items-center justify-between gap-3 text-[11px] text-emerald-700 bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
                  <div className="flex items-center gap-1.5 font-medium">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Nossa equipe envia o técnico homologado ideal • Pagamento 100% protegido pela plataforma</span>
                  </div>
                </div>

                {/* Botões de Ação */}
                <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 pt-1 border-t border-line">
                  <button
                    type="button"
                    onClick={() => setIsDropdownOpen(false)}
                    className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-muted hover:text-ink hover:bg-hover rounded-xl transition-colors cursor-pointer text-center"
                  >
                    Fechar
                  </button>

                  <button
                    type="button"
                    onClick={handleConfirmOrder}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-hover active:scale-98 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer"
                  >
                    <span>Solicitar Atendimento para este Problema</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

              </div>
            );
          })()}

        </div>
      )}

    </div>
  );
};

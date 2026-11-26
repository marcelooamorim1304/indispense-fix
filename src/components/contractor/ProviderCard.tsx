import React from 'react';
import { useApp } from '../../context/AppContext';
import { ProviderUser, ServiceOffering } from '../../types';
import { 
  Star, 
  ShieldCheck, 
  MapPin, 
  CheckCircle2, 
  ArrowRight, 
  Zap, 
  Clock, 
  Award,
  Sparkles,
  Camera,
  Headphones
} from 'lucide-react';

interface ProviderCardProps {
  provider: ProviderUser;
  services: ServiceOffering[];
  onSelect: (provider: ProviderUser, initialTab?: 'overview' | 'chat' | 'schedule' | 'escrow') => void;
  onRequestQuote: (provider: ProviderUser, service?: ServiceOffering) => void;
}

const getCategoryColor = (category: string) => {
  if (category.includes('Elétrica')) return 'bg-amber-50 text-amber-800 border-amber-200/90 font-medium';
  if (category.includes('Hidráulica')) return 'bg-sky-50 text-sky-800 border-sky-200/90 font-medium';
  if (category.includes('Alvenaria') || category.includes('Fachadas')) return 'bg-purple-50 text-purple-800 border-purple-200/90 font-medium';
  if (category.includes('Incêndio') || category.includes('AVCB')) return 'bg-rose-50 text-rose-800 border-rose-200/90 font-medium';
  if (category.includes('CFTV') || category.includes('Interfonia')) return 'bg-indigo-50 text-indigo-800 border-indigo-200/90 font-medium';
  if (category.includes('Elevadores')) return 'bg-emerald-50 text-emerald-800 border-emerald-200/90 font-medium';
  if (category.includes('Portões')) return 'bg-blue-50 text-blue-800 border-blue-200/90 font-medium';
  if (category.includes('Pintura')) return 'bg-teal-50 text-teal-800 border-teal-200/90 font-medium';
  if (category.includes('Ar Condicionado') || category.includes('Exaustão') || category.includes('Climatização') || category.includes('PMOC')) return 'bg-cyan-50 text-cyan-800 border-cyan-200/90 font-medium';
  return 'bg-blue-50 text-blue-800 border-blue-200/90 font-medium';
};

export const ProviderCard: React.FC<ProviderCardProps> = ({
  provider,
  services,
  onSelect,
  onRequestQuote,
}) => {
  const { openNegotiationChat } = useApp();
  const providerServices = services.filter((s) => s.providerId === provider.id && s.isActive);
  const startingPrice = providerServices.length > 0 
    ? Math.min(...providerServices.map(s => s.basePrice))
    : provider.hourlyRateEstimate || 180;

  const defaultAvatar = 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=400&q=80';
  const avatarSrc = provider.avatar || defaultAvatar;

  return (
    <div 
      className="group bg-white rounded-2xl border border-slate-200 hover:border-slate-300 hover:-translate-y-1 transition-all duration-300 p-6 flex flex-col justify-between relative overflow-hidden"
      style={{
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05)'
      }}
    >
      {/* Top subtle highlight line on hover */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0F3E4D] via-[#F58220] to-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

      <div>
        {/* Top Header: Photo, Name, Verified Seal, Ratings */}
        <div className="flex items-start justify-between gap-3.5">
          <div className="flex items-start gap-3.5">
            {/* Real Avatar with Verified Badge */}
            <div className="relative flex-shrink-0 cursor-pointer" onClick={() => onSelect(provider, 'overview')}>
              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/90 shadow-xs ring-2 ring-slate-100/90 group-hover:ring-[#F58220]/40 group-hover:border-[#0F3E4D]/40 transition-all duration-300">
                <img 
                  src={avatarSrc} 
                  alt={provider.tradeName}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = defaultAvatar;
                  }}
                />
              </div>
              {provider.verifiedBadges.creaOrCft && (
                <span 
                  className="absolute -bottom-1 -right-1 bg-emerald-600 text-white p-1 rounded-full ring-2 ring-white shadow-xs" 
                  title="Prestador Homologado"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
              )}
            </div>

            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 
                  className="font-bold text-slate-900 text-sm sm:text-base group-hover:text-blue-600 cursor-pointer transition-colors"
                  onClick={() => onSelect(provider, 'overview')}
                >
                  {provider.tradeName}
                </h3>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5 line-clamp-1">
                {provider.companyName}
              </p>
              {provider.technicalRegistry && (
                <span className="inline-block mt-1 font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                  {provider.technicalRegistry}
                </span>
              )}
            </div>
          </div>

          {/* Rating Badge */}
          <div className="text-right flex-shrink-0 bg-amber-50/80 border border-amber-200/80 px-2.5 py-1.5 rounded-xl">
            <div className="flex items-center justify-end gap-1 text-slate-900 font-bold text-xs sm:text-sm">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              <span>{provider.rating.toFixed(1).replace('.', ',')}</span>
            </div>
            <span className="text-[10px] text-slate-500 block">
              {provider.reviewCount} avaliações
            </span>
          </div>
        </div>

        {/* Bio description */}
        <p className="text-xs text-slate-600 mt-3.5 line-clamp-2 leading-relaxed">
          {provider.bio}
        </p>

        {/* Colorful Category Pills */}
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {provider.categories.map((cat) => (
            <span 
              key={cat}
              className={`text-[11px] px-2.5 py-0.5 rounded-full border ${getCategoryColor(cat)}`}
            >
              {cat}
            </span>
          ))}

          {provider.emergencyAvailable && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80 font-semibold flex items-center gap-1">
              <Zap className="w-3 h-3 text-rose-500 fill-rose-500" />
              <span>Plantão 24h</span>
            </span>
          )}
        </div>

        {/* Portfolio preview thumbnail if available */}
        {provider.portfolio && provider.portfolio.length > 0 && (
          <div 
            onClick={() => onSelect(provider, 'overview')}
            className="mt-3.5 p-2 bg-slate-50/80 hover:bg-blue-50/50 rounded-xl border border-slate-200/70 cursor-pointer flex items-center justify-between text-xs text-slate-600 transition-colors"
          >
            <div className="flex items-center gap-2">
              <Camera className="w-3.5 h-3.5 text-blue-600" />
              <span className="text-[11px] font-medium text-slate-700 truncate max-w-[200px]">
                {provider.portfolio[0].title}
              </span>
            </div>
            <span className="text-[10px] font-semibold text-blue-600">
              +{provider.portfolio.length} fotos
            </span>
          </div>
        )}

        {/* Highlights: Location & Completed jobs */}
        <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            <span className="truncate max-w-[120px] sm:max-w-none">{provider.city}, {provider.state}</span>
          </div>
          <div className="flex items-center gap-1 text-slate-700 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>{provider.completedJobsCount} obras concluídas</span>
          </div>
        </div>
      </div>

      {/* Footer Pricing & CTA */}
      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
        <div>
          <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">
            A partir de
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-extrabold text-slate-900 font-mono">
              R$ {startingPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap sm:flex-nowrap justify-end">
          <button
            onClick={() => onSelect(provider, 'overview')}
            className="text-xs text-slate-700 hover:text-slate-950 font-bold px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-all cursor-pointer"
          >
            Ver Detalhes
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              openNegotiationChat(provider);
            }}
            className="text-xs text-[#0F3E4D] hover:text-[#0B2C36] font-bold px-2.5 sm:px-3 py-2 rounded-xl bg-teal-50/70 hover:bg-teal-100/70 border border-teal-800/20 hover:border-teal-800/35 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
            title="Abrir canal oficial de mediação Indispense Fix com a equipe técnica"
          >
            <Headphones className="w-3.5 h-3.5 text-[#F58220]" />
            <span className="hidden sm:inline">Falar com Mediação</span>
            <span className="sm:hidden">Mediação</span>
          </button>
          
          <button
            onClick={() => onRequestQuote(provider)}
            className="text-xs text-white bg-gradient-to-r from-[#F58220] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] font-bold px-3.5 sm:px-4 py-2 rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-orange-500/25 active:scale-95 cursor-pointer flex-shrink-0"
            title="Contratação rápida em 2 passos com custódia Escrow"
          >
            <span>Contratar</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

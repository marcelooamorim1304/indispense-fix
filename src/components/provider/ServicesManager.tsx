import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ServiceOffering, ServiceCategory } from '../../types';
import { Plus, Trash2, Edit3, Wrench, X } from 'lucide-react';
import { Portal } from '../common/Portal';

const inputClass =
  'w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:outline-none focus:border-brand text-ink placeholder:text-faint';
const labelClass = 'block text-xs font-semibold text-ink-soft mb-1';

export const ServicesManager: React.FC = () => {
  const { currentUser, services, addServiceOffering, updateServiceOffering, deleteServiceOffering } = useApp();

  const providerId = currentUser?.id;
  const providerServices = services.filter((s) => s.providerId === providerId);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('Elétrica Predial');
  const [description, setDescription] = useState('');
  const [basePrice, setBasePrice] = useState<number>(350);
  const [priceType, setPriceType] = useState<'fixed' | 'per_hour' | 'inspection_fee'>('fixed');
  const [estimatedHours, setEstimatedHours] = useState<number>(3);

  const handleOpenAdd = () => {
    setEditingServiceId(null);
    setTitle('');
    setCategory('Elétrica Predial');
    setDescription('');
    setBasePrice(350);
    setPriceType('fixed');
    setEstimatedHours(3);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (service: ServiceOffering) => {
    setEditingServiceId(service.id);
    setTitle(service.title);
    setCategory(service.category);
    setDescription(service.description);
    setBasePrice(service.basePrice);
    setPriceType(service.priceType);
    setEstimatedHours(service.estimatedHours);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || basePrice <= 0) return;
    const data = { title: title.trim(), category, description: description.trim(), basePrice, priceType, estimatedHours };
    if (editingServiceId) {
      updateServiceOffering(editingServiceId, data);
    } else {
      addServiceOffering({ ...data, isActive: true });
    }
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-ink tracking-tight">Meus serviços</h2>
          <p className="text-sm text-muted mt-0.5">Serviços e preços que os condomínios veem ao contratar você.</p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2 bg-brand hover:bg-brand-hover text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Novo serviço
        </button>
      </div>

      {providerServices.length === 0 ? (
        <div className="bg-surface rounded-xl border border-line p-12 text-center">
          <Wrench className="w-10 h-10 text-faint mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-ink">Nenhum serviço cadastrado</h3>
          <p className="text-sm text-muted mt-1 max-w-sm mx-auto">
            Cadastre pelo menos um serviço para aparecer nas buscas dos síndicos.
          </p>
          <button
            onClick={handleOpenAdd}
            className="mt-4 px-4 py-2 bg-brand hover:bg-brand-hover text-white rounded-lg text-xs font-semibold cursor-pointer"
          >
            Cadastrar serviço
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {providerServices.map((service) => (
            <div
              key={service.id}
              className={`bg-surface rounded-xl border border-line p-5 flex flex-col justify-between transition-all shadow-xs hover:shadow-sm hover:border-line-strong ${
                service.isActive ? '' : 'opacity-70'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-xs text-muted block mb-0.5">{service.category}</span>
                    <h3 className="text-base font-semibold text-ink leading-snug">{service.title}</h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateServiceOffering(service.id, { isActive: !service.isActive })}
                    title={service.isActive ? 'Pausar serviço' : 'Reativar serviço'}
                    className={`shrink-0 text-xs font-medium px-2 py-1 rounded-md border cursor-pointer transition-colors ${
                      service.isActive
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-subtle text-muted border-line hover:bg-hover'
                    }`}
                  >
                    {service.isActive ? 'Ativo' : 'Pausado'}
                  </button>
                </div>

                <p className="text-sm text-ink-soft mt-2.5 leading-relaxed">{service.description}</p>
                <p className="mt-3 text-xs text-muted">Duração média: {service.estimatedHours} h</p>
              </div>

              <div className="mt-4 pt-3 border-t border-line flex items-center justify-between">
                <div className="flex items-baseline gap-1">
                  <span className="text-base font-semibold text-ink tabular-nums">
                    R$ {service.basePrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="text-xs text-muted">
                    {service.priceType === 'per_hour' ? 'por hora' : service.priceType === 'fixed' ? 'preço fechado' : 'visita técnica'}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleOpenEdit(service)}
                    className="p-2 text-muted hover:text-ink hover:bg-hover rounded-lg transition-colors cursor-pointer"
                    title="Editar"
                    aria-label="Editar serviço"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(`Remover "${service.title}" dos seus serviços?`)) deleteServiceOffering(service.id);
                    }}
                    className="p-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Excluir"
                    aria-label="Excluir serviço"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {isModalOpen && (
        <Portal>
        <div className="fixed inset-0 z-50 bg-gray-900/50 backdrop-blur-sm flex items-center justify-center p-4 anim-fade">
          <div role="dialog" aria-modal="true" className="bg-surface w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl shadow-xl border border-line anim-pop">
            <div className="p-5 border-b border-line flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink">
                {editingServiceId ? 'Editar serviço' : 'Novo serviço'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-hover cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className={labelClass}>Nome do serviço *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Manutenção do quadro de bombas"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Categoria</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value as ServiceCategory)} className={inputClass}>
                    <option value="Elétrica Predial">Elétrica predial</option>
                    <option value="Hidráulica & Barriletes">Hidráulica</option>
                    <option value="Alvenaria & Fachadas">Alvenaria e fachadas</option>
                    <option value="Elevadores & Acessibilidade">Elevadores</option>
                    <option value="CFTV & Interfonia">Câmeras e interfone</option>
                    <option value="Prevenção Contra Incêndio (AVCB)">Prevenção de incêndio (AVCB)</option>
                    <option value="Portões & Automatização">Portões</option>
                    <option value="Pintura & Impermeabilização">Pintura e impermeabilização</option>
                    <option value="Ar Condicionado & Exaustão">Ar-condicionado</option>
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Forma de cobrança</label>
                  <select
                    value={priceType}
                    onChange={(e) => setPriceType(e.target.value as 'fixed' | 'per_hour' | 'inspection_fee')}
                    className={inputClass}
                  >
                    <option value="fixed">Preço fechado</option>
                    <option value="per_hour">Por hora</option>
                    <option value="inspection_fee">Visita técnica</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Preço (R$) *</label>
                  <input
                    type="number"
                    min="1"
                    step="10"
                    required
                    value={basePrice}
                    onChange={(e) => setBasePrice(Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Duração média (horas)</label>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>O que está incluído *</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Mão de obra, testes, materiais, laudo..."
                  className={inputClass}
                />
              </div>

              {/* rodapé grudado embaixo do painel: sempre visível ao rolar */}
              <div className="sticky -bottom-5 -mx-5 -mb-5 px-5 py-4 bg-surface border-t border-line flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-muted hover:text-ink hover:bg-hover rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  {editingServiceId ? 'Salvar' : 'Publicar serviço'}
                </button>
              </div>
            </form>
          </div>
        </div>
        </Portal>
      )}
    </div>
  );
};

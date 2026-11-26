import React, { useState, useRef, useEffect } from 'react';
import { Portal } from '../common/Portal';
import { useApp, toLocalISODate, formatBRL } from '../../context/AppContext';
import { X, MapPin, Calendar, Clock, Camera, ArrowRight, ArrowLeft, Zap, AlertCircle, ShieldCheck, Trash2 } from 'lucide-react';
import { ContractorUser, ServiceCategory, GatewayRef } from '../../types';
import { GatewayCheckout, PaidInfo } from '../payment/GatewayCheckout';
import { ReceiptSummary } from '../payment/Receipt';
import { AnimatedCheck } from '../common/motion';
import { pickProviderFor } from '../../lib/assignProvider';
import { visitTime, hasSlotToday } from '../../lib/schedule';
import { CustodyNotice } from '../escrow/EscrowPanels';

export interface ServicePreset {
  id: string;
  title: string;
  category: ServiceCategory;
  shortDesc: string;
  /** Detalhe técnico — aparece só dentro do pedido */
  details?: string;
  basePrice: number;
  iconName: string;
}

interface QuickOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  service: ServicePreset;
  initialDescription?: string;
  initialUrgency?: 'baixa' | 'normal' | 'alta' | 'emergencial';
  onOrderSuccess: (jobId: string) => void;
}

type Shift = 'manha' | 'tarde' | 'emergencial';
type Day = 'hoje' | 'amanha' | 'outro';

const EMERGENCY_FEE = 110;
const EMERGENCY_TIME = 'Plantão em até 2 h';

const QuickOrderModalInner: React.FC<QuickOrderModalProps> = ({
  isOpen,
  onClose,
  service,
  initialDescription = '',
  initialUrgency = 'normal',
  onOrderSuccess,
}) => {
  const { currentUser, allProviders, createJobRequest, confirmScheduleAndEscrowPayment } = useApp();
  const contractor = currentUser?.role === 'contractor' ? (currentUser as ContractorUser) : null;

  const todayISO = toLocalISODate();
  const todayOpen = hasSlotToday();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [address, setAddress] = useState(contractor?.condoAddress ?? '');
  const [unitDetail, setUnitDetail] = useState('');
  const [day, setDay] = useState<Day>(todayOpen ? 'hoje' : 'amanha');
  const [customDate, setCustomDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return toLocalISODate(d);
  });
  const [shift, setShift] = useState<Shift>(
    initialUrgency === 'emergencial' ? 'emergencial' : todayOpen && visitTime('manha', true) === null ? 'tarde' : 'manha'
  );
  const [description, setDescription] = useState(initialDescription);
  const [photos, setPhotos] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [paying, setPaying] = useState(false);
  const [createdJobId, setCreatedJobId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<GatewayRef | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [providerName, setProviderName] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);

  const isEmergency = shift === 'emergencial';
  const total = service.basePrice + (isEmergency ? EMERGENCY_FEE : 0);

  // Hoje: períodos que já passaram ficam indisponíveis e o horário é o próximo válido (nunca no passado)
  const isToday = !isEmergency && (day === 'hoje' || (day === 'outro' && customDate === todayISO));
  const slot = (s: Exclude<Shift, 'emergencial'>) => visitTime(s, isToday);
  const shiftDisabled = (s: Shift) => s !== 'emergencial' && slot(s) === null;
  const visitTimeLabel = isEmergency ? EMERGENCY_TIME : (slot(shift as Exclude<Shift, 'emergencial'>) ?? '');

  useEffect(() => {
    if (shiftDisabled(shift)) setShift(!shiftDisabled('manha') ? 'manha' : !shiftDisabled('tarde') ? 'tarde' : 'emergencial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, customDate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && step !== 3 && !paying) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, step, paying]);

  if (!isOpen) return null;

  const effectiveDate = () => {
    if (isEmergency || day === 'hoje') return todayISO;
    if (day === 'amanha') {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      return toLocalISODate(d);
    }
    return customDate;
  };

  const dateLabel = () => {
    if (isEmergency || day === 'hoje') return 'Hoje';
    if (day === 'amanha') return 'Amanhã';
    const [y, m, d] = customDate.split('-');
    return `${d}/${m}/${y}`;
  };

  const validateStep1 = () => {
    const e: Record<string, string> = {};
    if (!address.trim()) e.address = 'Informe o endereço onde o técnico deve ir.';
    if (!isEmergency && day === 'outro' && (!customDate || customDate < todayISO)) e.date = 'Escolha uma data a partir de hoje.';
    if (description.trim().length < 10) e.description = 'Conte em poucas palavras o que está acontecendo (mínimo 10 caracteres).';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const goToPayment = () => {
    if (validateStep1()) setStep(2);
  };

  /** O gateway aprovou: cria o pedido já pago e em custódia */
  const handlePaid = ({ method, gateway }: PaidInfo) => {
    // técnico pela categoria do serviço (hidráulica → Demo Hidráulica, elétrica → Técnica Demo Elétrica…)
    const provider = pickProviderFor(service.category, allProviders);
    const fullDesc = [
      description.trim(),
      unitDetail.trim() ? `Local: ${unitDetail.trim()}` : '',
      photos.length ? `Fotos anexadas: ${photos.join(', ')}` : '',
    ].filter(Boolean).join('\n');

    const jobId = createJobRequest({
      providerId: provider.id,
      serviceId: service.id,
      title: isEmergency ? `${service.title} (emergência)` : service.title,
      category: service.category,
      description: fullDesc,
      urgency: isEmergency ? 'emergencial' : initialUrgency === 'emergencial' ? 'alta' : initialUrgency,
      agreedPrice: total,
    });
    // recalcula na hora do pagamento: se o horário passou enquanto o síndico pagava, usa o próximo válido
    const time = isEmergency
      ? EMERGENCY_TIME
      : visitTime(shift as Exclude<Shift, 'emergencial'>, isToday) ?? visitTime('tarde', isToday) ?? EMERGENCY_TIME;
    confirmScheduleAndEscrowPayment(jobId, effectiveDate(), time, method, total, gateway);

    setPaying(false);
    setCreatedJobId(jobId);
    setProviderName(provider.tradeName);
    setReceipt(gateway);
    setStep(3);
  };

  const chip = (active: boolean, disabled = false) =>
    `px-3 py-2.5 rounded-lg text-sm border text-left transition-colors ${
      disabled
        ? 'bg-subtle text-faint border-line cursor-not-allowed'
        : active
          ? 'bg-brand-soft border-brand text-ink ring-1 ring-brand cursor-pointer'
          : 'bg-surface border-line text-ink-soft hover:border-line-strong cursor-pointer'
    }`;

  const fieldErr = (key: string) =>
    errors[key] && (
      <p className="mt-1.5 text-sm text-rose-600 flex items-start gap-1.5" role="alert">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {errors[key]}
      </p>
    );

  return (
    <div
      className="fixed inset-0 z-50 bg-gray-900/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4 anim-fade"
      onMouseDown={e => { if (e.target === e.currentTarget && step !== 3 && !paying) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-title"
        className="bg-surface w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl shadow-xl border border-line flex flex-col max-h-[90vh] anim-pop"
      >
        {/* Cabeçalho */}
        {step !== 3 && (
          <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-line flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm text-muted">{step === 1 ? 'Etapa 1 de 2 · Detalhes da visita' : 'Etapa 2 de 2 · Pagamento'}</p>
              <h2 id="order-title" className="text-lg font-semibold text-ink mt-0.5">{service.title}</h2>
            </div>
            <button onClick={onClose} aria-label="Fechar" className="p-2 -m-1 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        )}
        {step !== 3 && (
          <div className="h-1 bg-subtle">
            <div className={`h-full bg-brand transition-all duration-500 ${step === 1 ? 'w-1/2' : 'w-full'}`} />
          </div>
        )}

        <div className="px-5 sm:px-6 py-5 overflow-y-auto flex-1">
          {step === 1 && (
            <div className="space-y-6 anim-fade">
              {service.details && (
                <p className="text-sm text-muted bg-subtle rounded-lg px-3.5 py-3">
                  <span className="font-medium text-ink-soft">O que está incluso: </span>{service.details}
                </p>
              )}

              <fieldset>
                <legend className="text-sm font-semibold text-ink flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-muted" /> Onde <span className="text-rose-600">*</span>
                </legend>
                {contractor?.condoName && <p className="text-sm text-muted mt-1">{contractor.condoName}</p>}
                <input
                  type="text"
                  value={address}
                  onChange={e => setAddress(e.target.value)}
                  placeholder="Endereço completo"
                  aria-label="Endereço"
                  aria-invalid={!!errors.address}
                  className={`mt-2 w-full text-sm bg-surface border rounded-lg px-3 py-2.5 text-ink placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-brand/20 ${errors.address ? 'border-rose-400' : 'border-line focus:border-brand'}`}
                />
                {fieldErr('address')}
                <input
                  type="text"
                  value={unitDetail}
                  onChange={e => setUnitDetail(e.target.value)}
                  placeholder="Local exato (opcional) — ex.: garagem G1, hall do bloco B"
                  aria-label="Local exato"
                  className="mt-2 w-full text-sm bg-surface border border-line rounded-lg px-3 py-2.5 text-ink placeholder:text-faint focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                />
              </fieldset>

              <fieldset>
                <legend className="text-sm font-semibold text-ink flex items-center gap-2">
                  <Clock className="w-4 h-4 text-muted" /> Horário
                </legend>
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {([
                    { id: 'manha', label: 'Manhã', hint: isToday && slot('manha') !== '09:00' ? `Hoje às ${slot('manha')}` : '8h às 12h' },
                    { id: 'tarde', label: 'Tarde', hint: isToday && slot('tarde') !== '14:00' ? `Hoje às ${slot('tarde')}` : '13h às 18h' },
                  ] as const).map(o => {
                    const disabled = shiftDisabled(o.id);
                    return (
                      <button key={o.id} type="button" disabled={disabled} onClick={() => setShift(o.id)} className={chip(shift === o.id, disabled)}>
                        <span className="block font-medium">{o.label}</span>
                        <span className="block text-xs text-muted">{disabled ? 'Indisponível hoje' : o.hint}</span>
                      </button>
                    );
                  })}
                  <button type="button" onClick={() => setShift('emergencial')} className={chip(isEmergency)}>
                    <span className="flex items-center gap-1.5 font-medium">
                      <Zap className="w-4 h-4 text-brand-ink" /> Emergência
                    </span>
                    <span className="block text-xs text-muted">Em até 2 h · + {formatBRL(EMERGENCY_FEE)}</span>
                  </button>
                </div>
              </fieldset>

              {!isEmergency && (
                <fieldset className="anim-fade">
                  <legend className="text-sm font-semibold text-ink flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-muted" /> Dia
                  </legend>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {([
                      { id: 'hoje', label: 'Hoje', disabled: !todayOpen },
                      { id: 'amanha', label: 'Amanhã', disabled: false },
                      { id: 'outro', label: 'Outra data', disabled: false },
                    ] as const).map(o => (
                      <button key={o.id} type="button" disabled={o.disabled} onClick={() => setDay(o.id)} className={`${chip(day === o.id, o.disabled)} text-center`}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                  {day === 'outro' && (
                    <input
                      type="date"
                      min={todayISO}
                      value={customDate}
                      onChange={e => setCustomDate(e.target.value)}
                      aria-label="Data da visita"
                      aria-invalid={!!errors.date}
                      className={`mt-2 w-full text-sm bg-surface border rounded-lg px-3 py-2.5 text-ink focus:outline-none focus:border-brand ${errors.date ? 'border-rose-400' : 'border-line'}`}
                    />
                  )}
                  {fieldErr('date')}
                </fieldset>
              )}

              <div>
                <label htmlFor="order-desc" className="text-sm font-semibold text-ink">
                  O que está acontecendo? <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="order-desc"
                  rows={3}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Ex.: o disjuntor do hall desarma toda vez que ligamos a bomba."
                  aria-invalid={!!errors.description}
                  className={`mt-2 w-full text-sm bg-surface border rounded-lg px-3 py-2.5 text-ink placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-brand/20 ${errors.description ? 'border-rose-400' : 'border-line focus:border-brand'}`}
                />
                {fieldErr('description')}
              </div>

              <div>
                <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={e => {
                  const names = Array.from(e.target.files ?? []).map(f => f.name);
                  setPhotos(p => [...p, ...names].slice(0, 6));
                  e.target.value = '';
                }} />
                <div className="flex items-center gap-2 flex-wrap">
                  <button type="button" onClick={() => fileRef.current?.click()} className="px-3 py-2 rounded-lg border border-dashed border-line-strong hover:bg-subtle text-sm text-ink-soft flex items-center gap-2 cursor-pointer">
                    <Camera className="w-4 h-4 text-muted" /> Adicionar fotos (opcional)
                  </button>
                  {photos.map((p, i) => (
                    <span key={`${p}-${i}`} className="text-xs bg-subtle border border-line text-ink-soft pl-2.5 pr-1 py-1 rounded-md flex items-center gap-1 max-w-[180px]">
                      <span className="truncate">{p}</span>
                      <button type="button" aria-label={`Remover ${p}`} onClick={() => setPhotos(ph => ph.filter((_, j) => j !== i))} className="p-0.5 rounded hover:bg-hover cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5 text-muted" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5 anim-fade">
              <div className="rounded-xl bg-subtle p-4 text-sm space-y-2">
                <div className="flex justify-between gap-4"><span className="text-muted">Serviço</span><span className="text-ink text-right">{service.title}</span></div>
                <div className="flex justify-between gap-4"><span className="text-muted">Quando</span><span className="text-ink text-right">{dateLabel()} · {isEmergency ? 'em até 2 h' : `${shift === 'manha' ? 'manhã' : 'tarde'}, ${visitTimeLabel}`}</span></div>
                {isEmergency && (
                  <div className="flex justify-between gap-4"><span className="text-muted">Atendimento de emergência</span><span className="text-ink">{formatBRL(EMERGENCY_FEE)}</span></div>
                )}
                <div className="flex justify-between gap-4 pt-2 border-t border-line font-semibold"><span className="text-ink">Total</span><span className="text-ink tabular-nums">{formatBRL(total)}</span></div>
              </div>

              <p className="text-sm text-muted flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                O valor fica em custódia com a Indispense Fix e só é liberado ao técnico depois que você aprova o serviço.
              </p>

              <GatewayCheckout
                amount={total}
                description={isEmergency ? `${service.title} (emergência)` : service.title}
                payerName={contractor?.condoName}
                onPaid={handlePaid}
                onBusyChange={setPaying}
              />
            </div>
          )}

          {step === 3 && (
            <div className="py-4 text-center space-y-4" role="status">
              <div className="flex justify-center"><AnimatedCheck /></div>
              <div className="anim-pop" style={{ animationDelay: '300ms' }}>
                <h2 className="text-xl font-semibold text-ink">Pagamento aprovado</h2>
                <p className="text-sm text-muted mt-1">
                  {formatBRL(total)} · status: <span className="font-medium text-sky-700">Pago – em custódia</span>
                </p>
              </div>
              <CustodyNotice className="text-left anim-pop" />
              {receipt && (
                <ReceiptSummary
                  className="anim-pop"
                  data={{ gateway: receipt, amount: total, description: service.title, payer: contractor?.condoName, orderId: createdJobId ?? undefined, provider: providerName, status: 'Pago – em custódia' }}
                />
              )}
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 sm:px-6 py-4 border-t border-line flex items-center justify-between gap-3">
          {step === 1 && (
            <>
              <button type="button" onClick={onClose} className="px-3 py-2.5 text-sm font-medium text-muted hover:text-ink cursor-pointer">Cancelar</button>
              <button type="button" onClick={goToPayment} className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-brand hover:bg-brand-hover flex items-center gap-2 cursor-pointer active:scale-[0.98] transition">
                Continuar · {formatBRL(total)} <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}
          {step === 2 && (
            <>
              <button type="button" disabled={paying} onClick={() => { setErrors({}); setStep(1); }} className="px-3 py-2.5 text-sm font-medium text-muted hover:text-ink flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                <ArrowLeft className="w-4 h-4" /> Voltar
              </button>
              <span className="text-sm font-semibold text-ink tabular-nums">Total {formatBRL(total)}</span>
            </>
          )}
          {step === 3 && (
            <button
              type="button"
              disabled={leaving}
              onClick={() => {
                if (!createdJobId || leaving) return; // um clique só: evita navegação repetida
                setLeaving(true);
                onOrderSuccess(createdJobId);
              }}
              className="w-full px-5 py-3 rounded-lg text-sm font-semibold text-white bg-brand hover:bg-brand-hover flex items-center justify-center gap-2 cursor-pointer anim-pop">
              Acompanhar pedido <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/** Sempre renderizado no <body> (ver Portal) */
export const QuickOrderModal: React.FC<QuickOrderModalProps> = (props) => <Portal><QuickOrderModalInner {...props} /></Portal>;

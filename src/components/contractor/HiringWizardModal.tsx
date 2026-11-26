import React, { useState, useEffect } from 'react';
import { Portal } from '../common/Portal';
import { useApp, toLocalISODate } from '../../context/AppContext';
import { ProviderUser, ServiceOffering, ServiceCategory, GatewayRef, ContractorUser } from '../../types';
import { X, ShieldCheck, Calendar, Clock, ArrowRight, ArrowLeft, AlertTriangle } from 'lucide-react';
import { parsePriceBR, formatBRL } from '../chat/NegotiationChatDrawer';
import { GatewayCheckout, PaidInfo } from '../payment/GatewayCheckout';
import { ReceiptSummary } from '../payment/Receipt';
import { visitTime } from '../../lib/schedule';

interface HiringWizardModalProps {
  provider: ProviderUser;
  initialService?: ServiceOffering;
  initialPrice?: number;
  initialDescription?: string;
  onClose: () => void;
  onSuccess: (jobId: string) => void;
}

type Shift = 'manha' | 'tarde' | 'plantao';

const SHIFTS: Record<Shift, { label: string; time: string }> = {
  manha: { label: 'Manhã (8h às 12h)', time: '09:00' },
  tarde: { label: 'Tarde (13h às 18h)', time: '14:00' },
  plantao: { label: 'Emergência (em até 2h)', time: 'Plantão Prioritário (em até 2h)' },
};

const formatDateBR = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
};

const HiringWizardModalInner: React.FC<HiringWizardModalProps> = ({
  provider,
  initialService,
  initialPrice,
  initialDescription,
  onClose,
  onSuccess,
}) => {
  const { createJobRequest, confirmScheduleAndEscrowPayment, currentUser } = useApp();
  const condoName = currentUser?.role === 'contractor' ? (currentUser as ContractorUser).condoName : undefined;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [description, setDescription] = useState<string>(
    initialDescription || initialService?.title || ''
  );
  const [priceInput, setPriceInput] = useState<string>(() => {
    const base = initialPrice && initialPrice > 0 ? initialPrice : initialService?.basePrice;
    return base ? formatBRL(base) : '';
  });
  const todayISO = toLocalISODate();
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalISODate(d);
  });
  const [selectedShift, setSelectedShift] = useState<Shift>('manha');
  const [isProcessing, setIsProcessing] = useState(false);
  const [createdJobId, setCreatedJobId] = useState('');
  const [receipt, setReceipt] = useState<GatewayRef | null>(null);
  const [formError, setFormError] = useState('');

  const price = parsePriceBR(priceInput);
  const priceIsValid = Number.isFinite(price) && price > 0;
  const negotiated = !!initialPrice && initialPrice > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && step !== 3 && !isProcessing && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, isProcessing, onClose]);

  const handleProceedToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return setFormError('Descreva o que precisa ser feito.');
    if (!selectedDate || selectedDate < todayISO) return setFormError('Escolha uma data a partir de hoje.');
    if (selectedShift !== 'plantao' && visitTime(selectedShift, selectedDate === todayISO) === null) {
      return setFormError(`O período da ${selectedShift === 'manha' ? 'manhã' : 'tarde'} de hoje já passou. Escolha outro período ou outro dia.`);
    }
    if (!priceIsValid) return setFormError('Informe um valor válido, por exemplo 680,00.');
    setFormError('');
    setStep(2);
  };

  const firstSentence = description.split(/[.\n]/)[0].trim();
  const title = firstSentence.length > 60 ? `${firstSentence.slice(0, 57)}…` : firstSentence;

  /** O gateway aprovou: cria o pedido já pago e em custódia */
  const handlePaid = ({ method, gateway }: PaidInfo) => {
    const category = (initialService?.category || provider.categories[0] || 'Elétrica Predial & QGBT') as ServiceCategory;

    const jobId = createJobRequest({
      providerId: provider.id,
      serviceId: initialService?.id,
      title,
      category,
      description: `${description.trim()}\nVisita: ${formatDateBR(selectedDate)}, ${SHIFTS[selectedShift].label}.`,
      urgency: selectedShift === 'plantao' ? 'emergencial' : 'normal',
      agreedPrice: price,
    });

    // horário nunca no passado: hoje usa o próximo horário válido do período
    const time = selectedShift === 'plantao'
      ? SHIFTS.plantao.time
      : visitTime(selectedShift, selectedDate === todayISO) ?? SHIFTS.plantao.time;
    confirmScheduleAndEscrowPayment(jobId, selectedDate, time, method, price, gateway);

    setCreatedJobId(jobId);
    setReceipt(gateway);
    setIsProcessing(false);
    setStep(3);
  };

  const inputCls =
    'w-full px-3.5 py-2.5 text-sm bg-surface border border-line rounded-xl focus:outline-none focus:border-brand text-ink placeholder:text-faint';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-gray-900/40 flex items-center justify-center p-3 sm:p-4 anim-fade">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Contratar serviço"
        className="bg-surface w-full max-w-xl rounded-2xl shadow-xl border border-line overflow-hidden flex flex-col my-auto max-h-[90vh] anim-pop"
      >
        {/* Cabeçalho */}
        <div className="border-b border-line px-6 py-4 flex-shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink">
                {step === 3 ? 'Pedido confirmado' : 'Contratar serviço'}
              </h2>
              <p className="text-xs text-muted truncate">{provider.tradeName}</p>
            </div>
            {step !== 3 && (
              <button
                onClick={onClose}
                disabled={isProcessing}
                className="p-2 rounded-xl text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer disabled:opacity-40"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {step !== 3 && (
            <div className="grid grid-cols-2 gap-3 mt-3">
              {['Detalhes', 'Pagamento'].map((label, i) => (
                <div key={label}>
                  <div className={`h-1 rounded-full transition-colors duration-300 ${step >= i + 1 ? 'bg-brand' : 'bg-line'}`} />
                  <span className={`text-xs mt-1.5 block ${step === i + 1 ? 'text-ink font-medium' : 'text-muted'}`}>
                    {i + 1}. {label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Passo 1 */}
          {step === 1 && (
            <form onSubmit={handleProceedToStep2} className="space-y-5 anim-pop" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="wiz-desc" className="text-sm font-medium text-ink">
                  O que precisa ser feito?
                </label>
                <textarea
                  id="wiz-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Ex.: revisão das bombas e do quadro de luz da garagem"
                  className={`${inputCls} leading-relaxed`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="wiz-date" className="text-sm font-medium text-ink flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-muted" /> Data da visita
                  </label>
                  <input
                    id="wiz-date"
                    type="date"
                    min={todayISO}
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="wiz-shift" className="text-sm font-medium text-ink flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-muted" /> Período
                  </label>
                  <select
                    id="wiz-shift"
                    value={selectedShift}
                    onChange={(e) => setSelectedShift(e.target.value as Shift)}
                    className={`${inputCls} cursor-pointer`}
                  >
                    {(Object.keys(SHIFTS) as Shift[]).map((s) => (
                      <option key={s} value={s}>
                        {SHIFTS[s].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="wiz-price" className="text-sm font-medium text-ink">
                  Valor do serviço
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-muted text-sm pointer-events-none">
                    R$
                  </span>
                  <input
                    id="wiz-price"
                    type="text"
                    inputMode="decimal"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value.replace(/[^0-9.,]/g, ''))}
                    onBlur={() => priceIsValid && setPriceInput(formatBRL(price))}
                    placeholder="0,00"
                    className={`${inputCls} pl-10 text-base font-semibold tabular-nums`}
                  />
                </div>
                <p className="text-xs text-muted">
                  {negotiated ? 'Valor combinado no chat.' : 'Informe o valor combinado com o prestador.'}
                </p>
              </div>

              {formError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {formError}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 px-4 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
              >
                Continuar para pagamento
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* Passo 2 */}
          {step === 2 && (
            <div className="space-y-5 anim-pop">
              <div className="p-4 bg-subtle rounded-xl border border-line space-y-2 text-sm">
                <p className="text-ink">{description}</p>
                <p className="text-muted">
                  {formatDateBR(selectedDate)} · {SHIFTS[selectedShift].label}
                </p>
                <div className="pt-2 border-t border-line flex items-center justify-between">
                  <span className="text-ink-soft">Total</span>
                  <span className="text-lg font-semibold text-ink tabular-nums">R$ {formatBRL(price)}</span>
                </div>
              </div>

              <p className="text-sm text-muted flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                O valor fica guardado pela plataforma e só é liberado ao prestador depois que você aprovar o serviço.
              </p>

              <GatewayCheckout
                amount={price}
                description={title || 'Serviço contratado'}
                payerName={condoName}
                onPaid={handlePaid}
                onBusyChange={setIsProcessing}
              />

              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={isProcessing}
                className="py-2.5 px-4 rounded-xl border border-line text-ink-soft hover:bg-hover text-sm font-medium transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar
              </button>
            </div>
          )}

          {/* Passo 3: pagamento aprovado */}
          {step === 3 && (
            <div className="py-6 text-center space-y-4">
              <svg viewBox="0 0 52 52" className="w-20 h-20 mx-auto" aria-hidden="true">
                <circle className="check-circle" cx="26" cy="26" r="24" fill="#ECFDF5" stroke="#10B981" strokeWidth="2" />
                <path
                  className="check-path"
                  d="M14 27 l8 8 l16 -18"
                  fill="none"
                  stroke="#059669"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              <div className="space-y-1.5 max-w-sm mx-auto anim-pop">
                <h3 className="text-xl font-semibold text-ink">Pagamento aprovado</h3>
                <p className="text-sm text-muted leading-relaxed">
                  Pedido #{createdJobId} confirmado. Os R$ {formatBRL(price)} ficam guardados até você aprovar o serviço.
                </p>
              </div>

              {receipt && (
                <ReceiptSummary
                  className="max-w-sm mx-auto anim-pop"
                  data={{ gateway: receipt, amount: price, description: title || 'Serviço contratado', payer: condoName, orderId: createdJobId, provider: provider.tradeName, status: 'Pago – em custódia' }}
                />
              )}

              <button
                type="button"
                onClick={() => onSuccess(createdJobId)}
                className="px-6 py-3 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-xl transition-colors cursor-pointer inline-flex items-center gap-2 active:scale-[0.98]"
              >
                Acompanhar pedido
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/** Sempre renderizado no <body> (ver Portal) */
export const HiringWizardModal: React.FC<HiringWizardModalProps> = (props) => <Portal><HiringWizardModalInner {...props} /></Portal>;

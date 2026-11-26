import React, { useState, useEffect, useRef } from 'react';
import { Portal } from '../common/Portal';
import { useApp } from '../../context/AppContext';
import { ProviderUser } from '../../types';
import { X, Send, CheckCircle2, Headphones, Edit2, ArrowRight } from 'lucide-react';

interface ChatBubble {
  id: string;
  sender: 'contractor' | 'assistant';
  text: string;
  time: string;
  proposalCard?: {
    title: string;
    scope: string;
    price: number;
  };
}

interface NegotiationChatDrawerProps {
  isOpen: boolean;
  provider: ProviderUser | null;
  onClose: () => void;
  onAcceptProposal: (provider: ProviderUser, agreedPrice: number, description?: string) => void;
}

/**
 * Converte valores digitados em reais para número.
 * Aceita "1.234,56", "1234,56", "750,5", "750.5", "1.500" e números.
 */
export const parsePriceBR = (value: string | number): number => {
  if (typeof value === 'number') return value;
  let s = value.replace(/R\$|\s/g, '').trim();
  if (!s) return NaN;
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
};

export const formatBRL = (n: number) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const nowTime = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const hasWord = (text: string, words: string[]) =>
  words.some((w) => new RegExp(`\\b${w}\\b`).test(text));

const SCOPE = 'Revisão e manutenção preventiva das instalações do condomínio';
const BASE_PRICE = 750;

const QUICK_CHIPS = ['Dúvida sobre o valor', 'Mudar o horário', 'Falar com atendente'];

const NegotiationChatDrawerInner: React.FC<NegotiationChatDrawerProps> = ({
  isOpen,
  provider,
  onClose,
  onAcceptProposal,
}) => {
  const { allProviders } = useApp();
  const activeProvider = provider || allProviders[0];

  const initialMessages = (): ChatBubble[] => [
    {
      id: 'msg-1',
      sender: 'assistant',
      text: 'Olá! Montamos um orçamento para o seu pedido. Se quiser, você pode propor outro valor ou tirar dúvidas por aqui.',
      time: nowTime(),
      proposalCard: { title: 'Orçamento', scope: SCOPE, price: BASE_PRICE },
    },
  ];

  const [agreedPrice, setAgreedPrice] = useState<number>(BASE_PRICE);
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [tempPriceInput, setTempPriceInput] = useState(formatBRL(BASE_PRICE));
  const [priceError, setPriceError] = useState('');
  const [messages, setMessages] = useState<ChatBubble[]>(initialMessages);
  const [inputMessage, setInputMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setAgreedPrice(BASE_PRICE);
      setTempPriceInput(formatBRL(BASE_PRICE));
      setMessages(initialMessages());
      setIsEditingPrice(false);
      setPriceError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeProvider?.id]);

  useEffect(() => {
    if (isOpen) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, isOpen]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const lastProposalId = [...messages].reverse().find((m) => m.proposalCard)?.id;

  const replyFor = (raw: string): string => {
    const text = normalize(raw);
    if (hasWord(text, ['atendente', 'humano', 'pessoa', 'falar'])) {
      return 'Pedido encaminhado. Um atendente da nossa equipe responde por este chat em horário comercial (seg. a sex., 8h às 18h).';
    }
    if (hasWord(text, ['duvida', 'valor', 'preco', 'caro', 'custa'])) {
      return 'O valor inclui deslocamento, mão de obra e o relatório final do serviço. Não há cobrança extra.';
    }
    if (hasWord(text, ['horario', 'data', 'quando', 'amanha', 'hoje', 'manha', 'tarde'])) {
      return 'Sem problema. Atendemos de manhã (8h às 12h) ou à tarde (13h às 18h). Você escolhe o período na próxima etapa.';
    }
    if (hasWord(text, ['art', 'laudo', 'garantia', 'nota'])) {
      return 'Todo serviço tem garantia e relatório técnico. Quando exigido, o prestador emite a ART.';
    }
    return 'Certo, anotado. Se estiver tudo bem com o orçamento, é só aprovar para seguir ao pagamento.';
  };

  const handleSendMessage = (textToSend?: string) => {
    const text = (textToSend ?? inputMessage).trim();
    if (!text) return;

    setMessages((prev) => [...prev, { id: `usr-${Date.now()}`, sender: 'contractor', text, time: nowTime() }]);
    setInputMessage('');
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      setMessages((prev) => [
        ...prev,
        { id: `asst-${Date.now()}`, sender: 'assistant', text: replyFor(text), time: nowTime() },
      ]);
    }, 700);
  };

  const handleUpdatePrice = () => {
    const num = parsePriceBR(tempPriceInput);
    if (!Number.isFinite(num) || num <= 0) {
      setPriceError('Informe um valor válido, por exemplo 680,00.');
      return;
    }
    setPriceError('');
    setAgreedPrice(num);
    setIsEditingPrice(false);
    const formatted = formatBRL(num);
    const stamp = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `usr-prc-${stamp}`, sender: 'contractor', text: `Proponho R$ ${formatted}.`, time: nowTime() },
      {
        id: `asst-prc-${stamp}`,
        sender: 'assistant',
        text: `Combinado. Atualizamos o orçamento para R$ ${formatted}.`,
        time: nowTime(),
        proposalCard: { title: 'Orçamento atualizado', scope: SCOPE, price: num },
      },
    ]);
  };

  const handleConfirmOrder = () => {
    onAcceptProposal(activeProvider, agreedPrice, SCOPE);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-gray-900/40 anim-fade" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Negociação do orçamento"
        className="relative w-full sm:w-[480px] lg:w-[520px] bg-surface h-full shadow-xl flex flex-col z-10 border-l border-line anim-slide-right text-ink"
      >
        {/* Cabeçalho */}
        <div className="px-5 py-4 bg-surface border-b border-line flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-brand-soft flex items-center justify-center text-brand-ink flex-shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-base text-ink">Orçamento e atendimento</h3>
              <p className="text-xs text-muted flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Central Indispense Fix
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer flex-shrink-0"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mensagens */}
        <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-4 bg-canvas">
          {messages.map((msg) => {
            const isContractor = msg.sender === 'contractor';
            const isLatestProposal = msg.id === lastProposalId;
            return (
              <div key={msg.id} className={`flex flex-col ${isContractor ? 'items-end' : 'items-start'} anim-pop`}>
                <span className="text-[11px] font-medium text-muted mb-1 px-1">
                  {isContractor ? 'Você' : 'Central Indispense Fix'}
                </span>

                <div
                  className={`max-w-[88%] rounded-2xl p-3.5 text-sm leading-relaxed border ${
                    isContractor
                      ? 'bg-brand-soft border-brand/20 text-ink rounded-tr-sm'
                      : 'bg-surface border-line text-ink rounded-tl-sm'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>

                  {msg.proposalCard && (
                    <div
                      className={`mt-3 p-4 rounded-xl border space-y-3 ${
                        isLatestProposal ? 'bg-surface border-line-strong' : 'bg-subtle border-line opacity-70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-ink">{msg.proposalCard.title}</span>
                        {!isLatestProposal && <span className="text-xs text-muted">Substituído</span>}
                      </div>

                      <p className="text-sm text-ink-soft">{msg.proposalCard.scope}</p>

                      <div className="pt-3 border-t border-line flex items-end justify-between gap-3">
                        <div>
                          <span className="text-xs text-muted block">Valor total</span>
                          <span className="text-xs text-muted">Mão de obra e deslocamento inclusos</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xl font-semibold text-ink tabular-nums whitespace-nowrap">
                            R$ {formatBRL(msg.proposalCard.price)}
                          </span>
                          {isLatestProposal && !isEditingPrice && (
                            <button
                              type="button"
                              onClick={() => {
                                setTempPriceInput(formatBRL(agreedPrice));
                                setPriceError('');
                                setIsEditingPrice(true);
                              }}
                              className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer"
                              aria-label="Propor outro valor"
                              title="Propor outro valor"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isLatestProposal && isEditingPrice && (
                        <div className="pt-3 border-t border-line space-y-2">
                          <label htmlFor="neg-price" className="text-xs font-medium text-ink-soft block">
                            Propor outro valor
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="relative flex-1 min-w-[120px]">
                              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-muted text-sm pointer-events-none">
                                R$
                              </span>
                              <input
                                id="neg-price"
                                type="text"
                                inputMode="decimal"
                                value={tempPriceInput}
                                onChange={(e) => setTempPriceInput(e.target.value.replace(/[^0-9.,]/g, ''))}
                                onKeyDown={(e) => e.key === 'Enter' && handleUpdatePrice()}
                                placeholder="0,00"
                                className="w-full pl-9 pr-3 py-2 text-sm text-ink bg-surface border border-line rounded-lg focus:outline-none focus:border-brand tabular-nums"
                                autoFocus
                              />
                            </div>
                            <button
                              type="button"
                              onClick={handleUpdatePrice}
                              className="px-3 py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
                            >
                              Enviar
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsEditingPrice(false)}
                              className="px-2 py-2 text-sm text-muted hover:text-ink cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                          {priceError && <p className="text-xs text-rose-600">{priceError}</p>}
                        </div>
                      )}

                      {isLatestProposal && (
                        <button
                          onClick={handleConfirmOrder}
                          className="w-full py-2.5 px-4 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Aprovar e ir para pagamento
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}

                  <span className="text-[11px] mt-1.5 block text-right text-muted tabular-nums">{msg.time}</span>
                </div>
              </div>
            );
          })}

          {isTyping && (
            <div className="flex items-center gap-2 text-muted text-xs py-1 anim-fade">
              <span className="flex gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-faint animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-faint animate-bounce [animation-delay:120ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-faint animate-bounce [animation-delay:240ms]" />
              </span>
              Central digitando…
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Respostas rápidas: quebram linha, nunca estouram */}
        <div className="px-4 py-3 bg-surface border-t border-line flex flex-wrap items-center gap-2 flex-shrink-0">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              onClick={() => handleSendMessage(chip)}
              className="text-xs px-3 py-1.5 rounded-full bg-surface border border-line text-ink-soft hover:border-brand hover:text-ink transition-colors cursor-pointer font-medium"
            >
              {chip}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="p-3.5 bg-surface border-t border-line flex items-center gap-2 flex-shrink-0"
        >
          <input
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder="Escreva sua mensagem"
            aria-label="Mensagem"
            className="flex-1 min-w-0 px-4 py-2.5 text-sm bg-subtle border border-line rounded-xl focus:outline-none focus:border-brand focus:bg-surface text-ink placeholder:text-faint"
          />
          <button
            type="submit"
            disabled={!inputMessage.trim()}
            className="p-2.5 bg-brand hover:bg-brand-hover disabled:opacity-40 text-white rounded-xl transition-colors cursor-pointer flex-shrink-0"
            aria-label="Enviar"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};

/** Sempre renderizado no <body> (ver Portal) */
export const NegotiationChatDrawer: React.FC<NegotiationChatDrawerProps> = (props) => <Portal><NegotiationChatDrawerInner {...props} /></Portal>;

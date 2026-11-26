import React, { useState, useRef, useEffect } from 'react';
import { Portal } from '../common/Portal';
import { useApp } from '../../context/AppContext';
import { X, Send, RotateCcw, MessageSquare } from 'lucide-react';
import { ContractorUser, ServiceCategory } from '../../types';
import { classifyLocally } from '../../services/aiTriageService';
import { pickProviderFor } from '../../lib/assignProvider';

type Urgency = 'baixa' | 'normal' | 'alta' | 'emergencial';

interface Option {
  label: string;
  action: () => void;
}

interface Message {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  time: string;
  options?: Option[];
  summaryCard?: {
    osNumber: string;
    category: string;
    description: string;
    urgency: string;
    location: string;
    schedule: string;
    photos: string[];
  };
}

interface TicketData {
  category?: ServiceCategory;
  description?: string;
  urgency?: Urgency;
  location?: string;
  schedule?: string;
  photoNames?: string[];
}

interface VirtualAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTicketCreated?: (jobId: string) => void;
}

const CATEGORIES: Array<{ label: string; value: ServiceCategory }> = [
  { label: 'Elétrica', value: 'Elétrica Predial & QGBT' },
  { label: 'Hidráulica e bombas', value: 'Hidráulica, Barriletes & Bombas de Recalque' },
  { label: 'Ar-condicionado', value: 'Climatização & PMOC' },
  { label: 'Obras e fachada', value: 'Restauração de Fachadas & Impermeabilização' },
  { label: 'Portão, interfone e câmeras', value: 'Portaria Remota, CFTV & Interfonia' },
  { label: 'Incêndio e para-raios', value: 'Prevenção de Incêndio (AVCB & SPDA)' },
  { label: 'Elevadores', value: 'Manutenção e Auditoria de Elevadores' },
];

const CATEGORY_BY_SERVICE: Record<string, ServiceCategory> = {
  'srv-eletrica': 'Elétrica Predial & QGBT',
  'srv-hidraulica': 'Hidráulica, Barriletes & Bombas de Recalque',
  'srv-incendio': 'Prevenção de Incêndio (AVCB & SPDA)',
  'srv-cftv': 'Portaria Remota, CFTV & Interfonia',
  'srv-civil': 'Restauração de Fachadas & Impermeabilização',
  'srv-climatizacao': 'Climatização & PMOC',
  'srv-elevadores': 'Manutenção e Auditoria de Elevadores',
};

const URGENCY_LABEL: Record<Urgency, string> = {
  baixa: 'Baixa — pode ser programado',
  normal: 'Normal — nos próximos dias',
  alta: 'Alta — afeta áreas comuns',
  emergencial: 'Emergência — risco ou parada total',
};

const nowTime = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const shortLabel = (cat?: ServiceCategory) => CATEGORIES.find((c) => c.value === cat)?.label || cat || 'Manutenção';

const VirtualAssistantModalInner: React.FC<VirtualAssistantModalProps> = ({ isOpen, onClose, onTicketCreated }) => {
  const { currentUser, createJobRequest, allProviders } = useApp();

  const [inputMessage, setInputMessage] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);

  // Ref evita closures antigas nas opções e efeitos colaterais dentro de setState
  const ticketRef = useRef<TicketData>({});
  const appendingRef = useRef(false);
  const usedMessageIds = useRef<Set<string>>(new Set());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const contractor = currentUser?.role === 'contractor' ? (currentUser as ContractorUser) : null;
  const condoName = contractor?.condoName || 'seu condomínio';

  useEffect(() => {
    if (isOpen && messages.length === 0) initConversation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const newId = () => `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const addUserMessage = (text: string) =>
    setMessages((prev) => [...prev, { id: newId(), sender: 'user', text, time: nowTime() }]);

  const reply = (text: string, options?: Option[], delay = 600, extra?: Partial<Message>) => {
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      setMessages((prev) => [...prev, { id: newId(), sender: 'assistant', text, time: nowTime(), options, ...extra }]);
    }, delay);
  };

  const initConversation = () => {
    ticketRef.current = {};
    appendingRef.current = false;
    usedMessageIds.current = new Set();
    const firstName = currentUser?.name?.split(' ')[0] || '';
    setMessages([
      {
        id: 'msg-init',
        sender: 'assistant',
        time: nowTime(),
        text: `Olá${firstName ? `, ${firstName}` : ''}! Vou abrir um chamado para ${condoName}.\n\nEscolha a área do problema ou descreva com suas palavras o que está acontecendo.`,
        options: CATEGORIES.map((c) => ({ label: c.label, action: () => selectCategory(c.value, c.label) })),
      },
    ]);
  };

  const askDescription = () =>
    reply(`Certo, **${shortLabel(ticketRef.current.category)}**. O que está acontecendo? Conte de forma simples.`);

  const askUrgency = () =>
    reply(
      'Anotado. Qual a urgência?',
      (Object.keys(URGENCY_LABEL) as Urgency[]).map((u) => ({ label: URGENCY_LABEL[u], action: () => selectUrgency(u) })),
      700
    );

  const selectCategory = (category: ServiceCategory, label: string) => {
    addUserMessage(label);
    ticketRef.current = { ...ticketRef.current, category };
    askDescription();
  };

  const selectUrgency = (urgency: Urgency) => {
    addUserMessage(URGENCY_LABEL[urgency]);
    ticketRef.current = { ...ticketRef.current, urgency };
    const address = contractor?.condoAddress || condoName;
    reply(
      `Qual o melhor período para a visita em **${condoName}**?`,
      [
        { label: 'Manhã (8h às 12h)', action: () => selectSchedule(address, 'Manhã (8h às 12h)') },
        { label: 'Tarde (13h às 18h)', action: () => selectSchedule(address, 'Tarde (13h às 18h)') },
      ],
      700
    );
  };

  const selectSchedule = (location: string, schedule: string) => {
    addUserMessage(schedule);
    ticketRef.current = { ...ticketRef.current, location, schedule };
    reply(
      'Tem fotos do local? Elas ajudam o técnico a levar as peças certas.',
      [
        { label: 'Anexar fotos', action: () => fileInputRef.current?.click() },
        { label: 'Seguir sem fotos', action: () => finishPhotos([]) },
      ],
      700
    );
  };

  const finishPhotos = (names: string[]) => {
    addUserMessage(names.length ? `${names.length} foto(s) anexada(s)` : 'Seguir sem fotos');
    ticketRef.current = { ...ticketRef.current, photoNames: names };
    showSummary();
  };

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const names = Array.from(e.target.files ?? []).map((f) => f.name).slice(0, 6);
    e.target.value = '';
    if (names.length) finishPhotos(names);
  };

  const showSummary = () => {
    const data = ticketRef.current;
    const osNumber = `OS-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    reply(
      'Confira o resumo do chamado:',
      [
        { label: 'Confirmar e abrir chamado', action: () => createTicket(osNumber) },
        { label: 'Adicionar detalhes', action: askMoreDetails },
        { label: 'Começar de novo', action: initConversation },
      ],
      900,
      {
        summaryCard: {
          osNumber,
          category: shortLabel(data.category),
          description: data.description || 'Vistoria e diagnóstico no local.',
          urgency: URGENCY_LABEL[data.urgency || 'normal'],
          location: data.location || condoName,
          schedule: data.schedule || 'A combinar',
          photos: data.photoNames || [],
        },
      }
    );
  };

  const askMoreDetails = () => {
    addUserMessage('Adicionar detalhes');
    appendingRef.current = true;
    reply('Pode escrever o que quiser acrescentar. Depois eu mostro o resumo atualizado.');
  };

  const createTicket = (osNumber: string) => {
    const data = ticketRef.current;
    const provider = pickProviderFor(data.category || 'Elétrica Predial & QGBT', allProviders);
    const jobId = createJobRequest({
      providerId: provider.id,
      title: `${shortLabel(data.category)} — ${osNumber}`,
      category: data.category || 'Elétrica Predial & QGBT',
      description: [
        data.description || 'Vistoria e diagnóstico no local.',
        `Local: ${data.location || condoName}`,
        `Período: ${data.schedule || 'A combinar'}`,
        data.photoNames?.length ? `Fotos: ${data.photoNames.join(', ')}` : '',
        '(Aberto pelo assistente)',
      ]
        .filter(Boolean)
        .join('\n'),
      urgency: data.urgency || 'normal',
      agreedPrice: 450,
    });

    addUserMessage('Confirmar e abrir chamado');
    reply(
      `Chamado **${osNumber}** aberto.\n\nNossa equipe vai definir o técnico e confirmar o horário. Você acompanha tudo e faz o pagamento protegido em **Ordens Ativas**.`,
      [
        {
          label: 'Ver em Ordens Ativas',
          action: () => {
            onClose();
            onTicketCreated?.(jobId);
          },
        },
        { label: 'Abrir outro chamado', action: initConversation },
      ],
      800
    );
  };

  const handleSendMessage = (e?: React.FormEvent) => {
    e?.preventDefault();
    const query = inputMessage.trim();
    if (!query) return;
    addUserMessage(query);
    setInputMessage('');
    const lower = query.toLowerCase();

    if (/whatsapp|telefone|contato do (tecnico|técnico|prestador)|escolher o (profissional|t[eé]cnico)/.test(lower)) {
      reply('O contato com o técnico é feito pela plataforma. Assim o serviço fica registrado e coberto pela garantia. Você pode falar com ele pelo chat do pedido.');
      return;
    }
    if (/como funciona|quanto custa|pre[cç]o/.test(lower)) {
      reply('Funciona assim: você abre o chamado, nós indicamos um técnico verificado e você paga pela plataforma. O valor só é liberado ao técnico depois que você aprova o serviço.');
      return;
    }

    const data = ticketRef.current;

    if (appendingRef.current) {
      appendingRef.current = false;
      ticketRef.current = { ...data, description: [data.description, query].filter(Boolean).join('\n') };
      showSummary();
      return;
    }

    if (!data.category) {
      // Texto livre logo no início: classifica a área e usa o texto como descrição
      const guess = classifyLocally(query);
      const category = (guess && CATEGORY_BY_SERVICE[guess.serviceId]) || 'Restauração de Fachadas & Impermeabilização';
      ticketRef.current = { ...data, category, description: query };
      reply(`Entendi. Parece ser um caso de **${shortLabel(category)}**.`, undefined, 500);
      setTimeout(askUrgency, 550);
      return;
    }

    if (!data.description) {
      ticketRef.current = { ...data, description: query };
      askUrgency();
      return;
    }

    if (!data.urgency) {
      reply('Escolha uma das opções de urgência acima para continuar.');
      return;
    }

    ticketRef.current = { ...data, description: [data.description, query].filter(Boolean).join('\n') };
    reply('Anotei esse detalhe no chamado.');
  };

  if (!isOpen) return null;

  const lastMessageId = messages[messages.length - 1]?.id;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-gray-900/40 anim-fade" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Assistente de chamados"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl bg-surface rounded-2xl shadow-xl border border-line overflow-hidden flex flex-col h-[90vh] max-h-[720px] text-ink anim-pop"
      >
        <input ref={fileInputRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={handleFiles} />

        {/* Cabeçalho */}
        <div className="px-5 py-4 bg-surface border-b border-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-brand-soft flex items-center justify-center text-brand-ink flex-shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink">Precisa de ajuda?</h2>
              <p className="text-xs text-muted truncate">Abra um chamado conversando com a Central</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={initConversation}
              className="p-2 rounded-xl text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer"
              title="Recomeçar"
              aria-label="Recomeçar conversa"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Conversa */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-canvas">
          {messages.map((msg) => {
            const isUser = msg.sender === 'user';
            const optionsActive = msg.id === lastMessageId && !isTyping && !usedMessageIds.current.has(msg.id);
            return (
              <div key={msg.id} className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'} anim-pop`}>
                <div className="max-w-[88%] sm:max-w-[80%] min-w-0 space-y-2">
                  <div
                    className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed border ${
                      isUser
                        ? 'bg-brand-soft border-brand/20 text-ink rounded-br-sm'
                        : 'bg-surface border-line text-ink rounded-bl-sm'
                    }`}
                  >
                    <div className="whitespace-pre-line break-words">
                      {msg.text.split('**').map((part, i) =>
                        i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
                      )}
                    </div>
                    <span className="block text-[11px] text-right mt-1 text-muted tabular-nums">{msg.time}</span>
                  </div>

                  {msg.summaryCard && (
                    <div className="p-4 rounded-xl bg-surface border border-line-strong space-y-2 text-sm">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-line">
                        <span className="font-semibold text-ink">{msg.summaryCard.osNumber}</span>
                        <span className="text-xs text-muted">{msg.summaryCard.category}</span>
                      </div>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
                        <dt className="text-muted">Problema</dt>
                        <dd className="text-ink whitespace-pre-line break-words">{msg.summaryCard.description}</dd>
                        <dt className="text-muted">Urgência</dt>
                        <dd className="text-ink">{msg.summaryCard.urgency}</dd>
                        <dt className="text-muted">Local</dt>
                        <dd className="text-ink break-words">{msg.summaryCard.location}</dd>
                        <dt className="text-muted">Período</dt>
                        <dd className="text-ink">{msg.summaryCard.schedule}</dd>
                        <dt className="text-muted">Fotos</dt>
                        <dd className="text-ink break-words">
                          {msg.summaryCard.photos.length ? msg.summaryCard.photos.join(', ') : 'Nenhuma'}
                        </dd>
                      </dl>
                    </div>
                  )}

                  {msg.options && msg.options.length > 0 && optionsActive && (
                    <div className="flex flex-wrap gap-2 pt-1 min-w-0">
                      {msg.options.map((opt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            // "Anexar fotos" só abre o seletor; não trava as opções
                            if (opt.label !== 'Anexar fotos') usedMessageIds.current.add(msg.id);
                            opt.action();
                          }}
                          className="max-w-full break-words text-left px-3 py-1.5 rounded-full text-sm font-medium bg-surface border border-line text-ink-soft hover:border-brand hover:text-ink transition-colors cursor-pointer active:scale-[0.98]"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {isTyping && (
            <div className="flex items-center gap-1.5 px-3 py-2.5 rounded-2xl bg-surface border border-line w-fit anim-fade" aria-label="Digitando">
              <span className="w-1.5 h-1.5 rounded-full bg-faint animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-faint animate-bounce [animation-delay:0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-faint animate-bounce [animation-delay:0.3s]" />
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Entrada */}
        <form onSubmit={handleSendMessage} className="p-3 sm:p-4 bg-surface border-t border-line flex items-center gap-2">
          <input
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder="Ex.: o portão da garagem não fecha"
            aria-label="Mensagem"
            className="flex-1 min-w-0 px-4 py-2.5 bg-subtle border border-line rounded-xl text-sm text-ink placeholder:text-faint focus:outline-none focus:border-brand focus:bg-surface transition-colors"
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
export const VirtualAssistantModal: React.FC<VirtualAssistantModalProps> = (props) => <Portal><VirtualAssistantModalInner {...props} /></Portal>;

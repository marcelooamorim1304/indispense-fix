import React, { useState, useEffect, useRef } from 'react';
import { Portal } from '../common/Portal';
import { useApp } from '../../context/AppContext';
import { ContractJob } from '../../types';
import { X, Send, MessageSquare } from 'lucide-react';

interface ServiceChatModalProps {
  job: ContractJob;
  onClose: () => void;
}

const ServiceChatModalInner: React.FC<ServiceChatModalProps> = ({ job, onClose }) => {
  const { currentUser, currentRole, messages, sendChatMessage } = useApp();
  const [inputText, setInputText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const jobMessages = messages[job.id] || [];
  const counterpart = currentRole === 'provider' ? job.condoName : job.providerName;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [jobMessages.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text) return;
    sendChatMessage(job.id, text);
    setInputText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-gray-900/40 flex items-center justify-center p-3 sm:p-4 anim-fade"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Chat do pedido ${job.id}`}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface w-full max-w-2xl h-[min(620px,90vh)] rounded-2xl shadow-xl border border-line flex flex-col overflow-hidden anim-pop"
      >
        {/* Cabeçalho */}
        <div className="px-5 py-4 bg-surface border-b border-line flex items-center justify-between gap-3 flex-shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-ink truncate">{job.title}</h3>
            <p className="text-xs text-muted truncate mt-0.5">
              Pedido #{job.id} · {counterpart} · Central Indispense Fix
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar chat"
            className="p-2 rounded-xl text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mensagens */}
        <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-3 bg-canvas">
          {jobMessages.length === 0 ? (
            <div className="text-center py-12 text-sm text-muted space-y-2">
              <MessageSquare className="w-8 h-8 text-faint mx-auto" />
              <p>Use este chat para combinar acesso, horário ou tirar dúvidas sobre o serviço.</p>
            </div>
          ) : (
            jobMessages.map((msg) => {
              const isMine = !!currentUser && msg.senderId === currentUser.id;
              const isCentral = msg.senderRole === 'intermediary' || msg.senderId === 'indispense-central';
              const label = isMine ? 'Você' : isCentral ? 'Central Indispense Fix' : msg.senderName;

              return (
                <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} anim-pop`}>
                  <span className="text-[11px] font-medium text-muted mb-1 px-1">{label}</span>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm border ${
                      isMine
                        ? 'bg-brand-soft border-brand/20 text-ink rounded-br-sm'
                        : isCentral
                        ? 'bg-subtle border-line text-ink-soft rounded-bl-sm'
                        : 'bg-surface border-line text-ink rounded-bl-sm'
                    }`}
                  >
                    <p className="leading-relaxed whitespace-pre-wrap break-words">{msg.text}</p>
                    <span className="text-[11px] mt-1 block text-right text-muted tabular-nums">
                      {new Date(msg.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Campo de mensagem */}
        <form onSubmit={handleSend} className="p-3.5 bg-surface border-t border-line flex items-center gap-2 flex-shrink-0">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Escreva uma mensagem"
            aria-label="Mensagem"
            className="flex-1 min-w-0 px-4 py-2.5 text-sm bg-subtle border border-line rounded-xl focus:outline-none focus:border-brand focus:bg-surface text-ink placeholder:text-faint"
          />
          <button
            type="submit"
            disabled={!inputText.trim()}
            aria-label="Enviar mensagem"
            className="p-2.5 bg-brand hover:bg-brand-hover disabled:opacity-40 text-white rounded-xl transition-colors cursor-pointer flex-shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};

/** Sempre renderizado no <body> (ver Portal) */
export const ServiceChatModal: React.FC<ServiceChatModalProps> = (props) => <Portal><ServiceChatModalInner {...props} /></Portal>;

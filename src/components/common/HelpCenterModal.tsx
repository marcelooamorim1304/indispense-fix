import React, { useEffect } from 'react';
import { Portal } from './Portal';
import { X, Phone, Mail } from 'lucide-react';

interface HelpCenterModalProps {
  onClose: () => void;
}

const FAQ = [
  {
    q: 'Quando o prestador recebe o pagamento?',
    a: 'O valor fica guardado pela plataforma desde o pagamento. Ele só é liberado depois que você confere o serviço e aprova em "Histórico".',
  },
  {
    q: 'Como os prestadores são escolhidos?',
    a: 'Conferimos registro no CREA/CFT, CNPJ ativo, antecedentes e seguro de responsabilidade civil antes de liberar o cadastro.',
  },
  {
    q: 'E se o serviço não ficar bom?',
    a: 'Não aprove o serviço e fale com a gente pelo chat do pedido. O valor continua guardado até a situação ser resolvida, sem custo para o condomínio.',
  },
];

const HelpCenterModalInner: React.FC<HelpCenterModalProps> = ({ onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm anim-fade" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Central de ajuda"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg bg-surface rounded-2xl shadow-xl border border-line overflow-hidden anim-pop"
      >
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">Central de ajuda</h2>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-ink">Perguntas frequentes</h3>
            {FAQ.map((item) => (
              <div key={item.q} className="p-3.5 rounded-xl border border-line bg-subtle">
                <p className="text-sm font-medium text-ink">{item.q}</p>
                <p className="text-sm text-muted mt-1 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-ink">Fale com a gente</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
              <a
                href="mailto:suporte@indispensefix.com.br"
                className="p-3 rounded-xl border border-line flex items-center gap-2.5 hover:bg-hover hover:border-line-strong transition-colors"
              >
                <Mail className="w-4 h-4 text-accent shrink-0" />
                <span className="min-w-0">
                  <span className="text-xs text-muted block">E-mail</span>
                  <span className="text-ink truncate block">suporte@indispensefix.com.br</span>
                </span>
              </a>
              <a
                href="tel:+5514998130013"
                className="p-3 rounded-xl border border-line flex items-center gap-2.5 hover:bg-hover hover:border-line-strong transition-colors"
              >
                <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  <span className="text-xs text-muted block">Telefone e WhatsApp</span>
                  <span className="text-ink">(14) 99813-0013</span>
                </span>
              </a>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/** Sempre renderizado no <body> (ver Portal) */
export const HelpCenterModal: React.FC<HelpCenterModalProps> = (props) => <Portal><HelpCenterModalInner {...props} /></Portal>;

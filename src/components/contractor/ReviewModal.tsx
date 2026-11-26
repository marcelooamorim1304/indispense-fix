import React, { useEffect, useState } from 'react';
import { Portal } from '../common/Portal';
import { useApp } from '../../context/AppContext';
import { ContractJob } from '../../types';
import { X, Star } from 'lucide-react';

interface ReviewModalProps {
  job: ContractJob;
  onClose: () => void;
  onSuccess: () => void;
}

const LABELS = ['', 'Ruim', 'Regular', 'Bom', 'Muito bom', 'Excelente'];

const ReviewModalInner: React.FC<ReviewModalProps> = ({ job, onClose, onSuccess }) => {
  const { currentUser, submitReview } = useApp();
  const isContractor = currentUser?.role === 'contractor';

  const [rating, setRating] = useState(5);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    window.setTimeout(() => {
      submitReview(job.id, rating, comment.trim() || LABELS[rating], {
        punctuality: rating,
        cleanliness: rating,
        technicalStandard: rating,
      });
      setSending(false);
      onSuccess();
    }, 400);
  };

  const shown = hover || rating;

  return (
    <div
      className="fixed inset-0 z-50 bg-gray-900/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4 anim-fade"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="review-title" className="bg-surface w-full sm:max-w-md max-h-[90vh] rounded-t-2xl sm:rounded-2xl shadow-xl border border-line overflow-hidden flex flex-col anim-pop">
        <div className="px-6 pt-5 pb-4 border-b border-line flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 id="review-title" className="text-lg font-semibold text-ink">
              {isContractor ? 'Como foi o atendimento?' : 'Como foi atender este condomínio?'}
            </h2>
            <p className="text-sm text-muted mt-0.5 truncate">{job.title}</p>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="p-2 -m-1 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-5">
          <div className="text-center">
            <div className="flex items-center justify-center gap-1" role="radiogroup" aria-label="Nota">
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  type="button"
                  key={star}
                  role="radio"
                  aria-checked={rating === star}
                  aria-label={`${star} estrela${star > 1 ? 's' : ''}`}
                  onMouseEnter={() => setHover(star)}
                  onMouseLeave={() => setHover(0)}
                  onClick={() => setRating(star)}
                  className="p-1 hover:scale-110 transition-transform cursor-pointer"
                >
                  <Star className={`w-9 h-9 transition-colors ${shown >= star ? 'fill-amber-400 text-amber-400' : 'text-line-strong'}`} />
                </button>
              ))}
            </div>
            <p className="text-sm font-medium text-ink-soft mt-2">{LABELS[shown]}</p>
          </div>

          <div>
            <label htmlFor="review-comment" className="block text-sm font-medium text-ink-soft mb-1.5">
              Comentário (opcional)
            </label>
            <textarea
              id="review-comment"
              rows={3}
              value={comment}
              onChange={e => setComment(e.target.value)}
              placeholder="Pontualidade, limpeza, resultado do serviço…"
              className="w-full px-3 py-2.5 text-sm bg-surface border border-line rounded-lg focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 text-ink placeholder:text-faint"
            />
          </div>
          </div>

          {/* rodapé sempre visível */}
          <div className="shrink-0 px-6 py-4 border-t border-line bg-surface flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2.5 text-sm font-medium text-muted hover:text-ink rounded-lg cursor-pointer">
              Agora não
            </button>
            <button type="submit" disabled={sending} className="px-5 py-2.5 text-sm font-semibold text-white bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-lg cursor-pointer">
              {sending ? 'Enviando…' : 'Enviar avaliação'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/** Sempre renderizado no <body> (ver Portal) */
export const ReviewModal: React.FC<ReviewModalProps> = (props) => <Portal><ReviewModalInner {...props} /></Portal>;

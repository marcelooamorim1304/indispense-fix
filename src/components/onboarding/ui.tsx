import React, { useId, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, Camera, FileText, Upload, X, ZoomIn, ZoomOut, RefreshCw } from 'lucide-react';
import type { VerificationFile } from '../../types';
import { fileToVerificationFile } from '../../lib/verification';
import { Portal } from '../common/Portal';

export const inputCls = (invalid?: boolean) =>
  `w-full px-3.5 py-2.5 text-[15px] bg-surface border rounded-xl text-ink placeholder:text-faint transition-[border-color,box-shadow] focus:outline-none focus:ring-4 disabled:bg-subtle ${
    invalid ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : 'border-line hover:border-line-strong focus:border-brand focus:ring-brand/15'
  }`;

export const ErrorText: React.FC<{ id?: string; children?: React.ReactNode }> = ({ id, children }) =>
  children ? (
    <motion.p id={id} initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} className="mt-1.5 text-sm text-rose-600 flex items-start gap-1.5" role="alert">
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> <span>{children}</span>
    </motion.p>
  ) : null;

/** Campo com rótulo, dica e erro ligados por aria-describedby */
export const Field: React.FC<{
  label: string;
  error?: string;
  hint?: React.ReactNode;
  required?: boolean;
  children: (p: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => React.ReactNode;
}> = ({ label, error, hint, required, children }) => {
  const id = useId();
  const errId = `${id}-err`;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink-soft mb-1.5">
        {label} {required && <span className="text-rose-600">*</span>}
      </label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': error ? errId : undefined })}
      {hint && !error && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
      <ErrorText id={errId}>{error}</ErrorText>
    </div>
  );
};

export const SectionTitle: React.FC<{ title: string; text?: string }> = ({ title, text }) => (
  <div className="mb-5">
    <h2 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">{title}</h2>
    {text && <p className="text-sm text-muted mt-1">{text}</p>}
  </div>
);

export const Chip: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({ active, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`px-3.5 py-2 rounded-xl text-sm border transition-colors cursor-pointer ${
      active ? 'bg-brand-soft border-brand text-ink ring-1 ring-brand font-medium' : 'bg-surface border-line text-ink-soft hover:border-line-strong'
    }`}
  >
    {children}
  </button>
);

/**
 * Envio de arquivo com prévia. `guide` desenha uma moldura de enquadramento (documento).
 * No celular, `capture` abre direto a câmera traseira.
 */
export const FileSlot: React.FC<{
  label: string;
  value?: VerificationFile;
  onChange: (f: VerificationFile | undefined) => void;
  accept?: string;
  capture?: boolean;
  guide?: 'documento' | 'livre';
  error?: string;
  status?: React.ReactNode;
  compact?: boolean;
}> = ({ label, value, onChange, accept = 'image/*', capture, guide = 'livre', error, status, compact }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [readError, setReadError] = useState('');

  const handle = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setReadError('');
    try {
      onChange(await fileToVerificationFile(file));
    } catch {
      setReadError('Não foi possível ler este arquivo. Tente uma foto JPG ou PNG.');
    } finally {
      setBusy(false);
    }
  };

  const aspect = guide === 'documento' ? 'aspect-[856/540]' : compact ? 'aspect-square' : 'aspect-[4/3]';
  return (
    <div>
      <p className="text-sm font-semibold text-ink-soft mb-1.5">{label}</p>
      <div className={`relative ${aspect} rounded-xl border-2 border-dashed overflow-hidden ${error ? 'border-rose-300 bg-rose-50/40' : 'border-line-strong bg-subtle'}`}>
        {value?.kind === 'image' && value.dataUrl ? (
          <img src={value.dataUrl} alt={label} className="absolute inset-0 w-full h-full object-contain bg-white" />
        ) : value?.kind === 'pdf' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted p-3 text-center">
            <FileText className="w-8 h-8" />
            <span className="text-xs break-all">{value.name}</span>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
            {guide === 'documento' && (
              // moldura de enquadramento: cantos
              <div className="absolute inset-4 pointer-events-none" aria-hidden="true">
                {['top-0 left-0 border-t-2 border-l-2', 'top-0 right-0 border-t-2 border-r-2', 'bottom-0 left-0 border-b-2 border-l-2', 'bottom-0 right-0 border-b-2 border-r-2'].map(c => (
                  <span key={c} className={`absolute w-6 h-6 border-brand rounded-sm ${c}`} />
                ))}
              </div>
            )}
            <Upload className="w-6 h-6 text-muted" />
            <span className="text-xs text-muted max-w-[220px]">
              {guide === 'documento' ? 'Enquadre o documento inteiro, com boa luz e sem reflexo' : 'Envie uma foto ou arquivo'}
            </span>
          </div>
        )}
        {busy && (
          <div className="absolute inset-0 bg-surface/80 flex items-center justify-center">
            <span className="w-6 h-6 border-2 border-brand/30 border-t-brand rounded-full animate-spin" />
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input ref={inputRef} type="file" accept={accept} className="hidden" onChange={e => { handle(e.target.files?.[0]); e.target.value = ''; }} />
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { handle(e.target.files?.[0]); e.target.value = ''; }} />
        <button type="button" onClick={() => inputRef.current?.click()} className="px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-subtle text-xs font-semibold text-ink-soft flex items-center gap-1.5 cursor-pointer">
          {value ? <RefreshCw className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />} {value ? 'Trocar' : 'Enviar arquivo'}
        </button>
        {capture && (
          <button type="button" onClick={() => camRef.current?.click()} className="px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-subtle text-xs font-semibold text-ink-soft flex items-center gap-1.5 cursor-pointer">
            <Camera className="w-3.5 h-3.5" /> Usar câmera
          </button>
        )}
        {value && (
          <button type="button" onClick={() => onChange(undefined)} className="px-2 py-1.5 rounded-lg text-xs text-muted hover:text-rose-600 cursor-pointer">
            Remover
          </button>
        )}
        {status}
      </div>
      <ErrorText>{readError || error}</ErrorText>
    </div>
  );
};

/** Visualizador com zoom (admin e revisão) */
export const Lightbox: React.FC<{ file: VerificationFile | null; onClose: () => void }> = ({ file, onClose }) => {
  const [zoom, setZoom] = useState(1);
  React.useEffect(() => {
    if (!file) return;
    setZoom(1);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [file, onClose]);
  return (
    <Portal>
      <AnimatePresence>
        {file && (
          <motion.div
            className="fixed inset-0 z-[80] bg-black/85 flex flex-col"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={file.name}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
              <span className="text-sm truncate">{file.name}</span>
              <div className="flex items-center gap-1">
                {file.kind === 'image' && (
                  <>
                    <button type="button" onClick={() => setZoom(z => Math.max(1, z - 0.5))} aria-label="Diminuir zoom" className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"><ZoomOut className="w-5 h-5" /></button>
                    <span className="text-xs w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
                    <button type="button" onClick={() => setZoom(z => Math.min(4, z + 0.5))} aria-label="Aumentar zoom" className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"><ZoomIn className="w-5 h-5" /></button>
                  </>
                )}
                <button type="button" onClick={onClose} aria-label="Fechar" className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"><X className="w-5 h-5" /></button>
              </div>
            </div>
            <div className="flex-1 overflow-auto" data-lenis-prevent onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
              {file.kind === 'image' && file.dataUrl ? (
                <div className="min-h-full flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
                  <img
                    src={file.dataUrl}
                    alt={file.name}
                    onClick={() => setZoom(z => (z >= 2 ? 1 : z + 1))}
                    style={{ width: `${zoom * 100}%`, maxWidth: zoom === 1 ? 'min(100%, 1100px)' : 'none' }}
                    className={`rounded-lg bg-white shadow-2xl ${zoom >= 2 ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
                  />
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center gap-3 text-white/80 p-6 text-center">
                  <FileText className="w-12 h-12" />
                  <p className="text-sm">{file.name}</p>
                  <p className="text-xs text-white/50">Pré-visualização de PDF não disponível no modo demonstração.</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
};

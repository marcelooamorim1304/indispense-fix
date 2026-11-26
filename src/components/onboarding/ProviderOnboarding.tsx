import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, Save, X, Sparkles, Send, History } from 'lucide-react';
import { useApp, PROVIDER_DRAFT_KEY } from '../../context/AppContext';
import type { ProviderApplication, VerificationFile } from '../../types';
import { STEPS, validateStep, emptyApplication, StepErrors } from '../../lib/verification';
import { IndispenseLogo } from '../common/IndispenseLogo';
import { focusFirstError } from '../../lib/focusFirstError';
import { StepPersonal, StepBusiness, StepDocument, StepBiometrics, StepExperience, StepCompliance, StepReview, demoFill } from './OnboardingSteps';

interface Props {
  onExit: () => void;
  onSubmitted: () => void;
  /** reenvio após "Solicitar ajuste" do admin */
  resubmit?: { verificationId: string; application: ProviderApplication; startStep: number; items?: string[]; message?: string };
}

type Draft = { app: ProviderApplication; step: number; savedAt: string };

const loadDraft = (): Draft | null => {
  try {
    const raw = localStorage.getItem(PROVIDER_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
};

/** Tira as imagens do rascunho se o armazenamento do navegador estiver cheio */
const withoutImages = (a: ProviderApplication): ProviderApplication => {
  const strip = (f?: VerificationFile) => (f ? { ...f, dataUrl: undefined } : undefined);
  return {
    ...a,
    document: { ...a.document, front: undefined, back: undefined, legibility: 'pendente' },
    biometrics: { ...a.biometrics, selfie: undefined, similarity: undefined },
    experience: { ...a.experience, portfolio: [], certificates: a.experience.certificates.map(c => ({ ...c, file: strip(c.file) })) },
    compliance: { ...a.compliance, addressProof: strip(a.compliance.addressProof), criminalRecord: strip(a.compliance.criminalRecord) },
  };
};

const saveDraft = (app: ProviderApplication, step: number): 'ok' | 'sem_fotos' | 'erro' => {
  const write = (a: ProviderApplication) => localStorage.setItem(PROVIDER_DRAFT_KEY, JSON.stringify({ app: a, step, savedAt: new Date().toISOString() } satisfies Draft));
  try { write(app); return 'ok'; } catch {
    try { write(withoutImages(app)); return 'sem_fotos'; } catch { return 'erro'; }
  }
};

export const ProviderOnboarding: React.FC<Props> = ({ onExit, onSubmitted, resubmit }) => {
  const { submitProviderApplication, resubmitProviderApplication } = useApp();
  const [app, setApp] = useState<ProviderApplication>(() => resubmit?.application ?? emptyApplication());
  const [step, setStep] = useState(resubmit?.startStep ?? 0);
  const [dir, setDir] = useState(1);
  const [errors, setErrors] = useState<StepErrors>({});
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(() => (resubmit ? null : loadDraft()));
  const scrollRef = useRef<HTMLDivElement>(null);

  const isLast = step === STEPS.length - 1;
  const pwRule = { password, confirm, required: !resubmit };

  // salva o rascunho a cada troca de etapa (silencioso)
  useEffect(() => {
    if (!resubmit && step > 0) saveDraft(app, step);
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // depois de uma tentativa com erro, revalida enquanto a pessoa corrige (a mensagem some quando o campo fica certo)
  const hasErrors = Object.keys(errors).length > 0;
  useEffect(() => {
    if (!hasErrors) return;
    const e = validateStep(step, app, pwRule);
    setErrors(prev => Object.fromEntries(Object.entries(prev).filter(([k]) => e[k]).map(([k]) => [k, e[k]])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app, password, confirm]);

  const goTo = (s: number) => { setDir(s > step ? 1 : -1); setErrors({}); setStep(s); };

  const next = () => {
    const e = validateStep(step, app, pwRule);
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error('Confira os campos destacados.');
      focusFirstError(); // rola até o primeiro erro e foca o campo
      return;
    }
    if (!isLast) { goTo(step + 1); return; }
    // revisão: valida todas as etapas antes de enviar
    for (let s = 0; s < STEPS.length; s++) {
      const es = validateStep(s, app, pwRule);
      if (Object.keys(es).length) {
        toast.error(`Falta completar: ${STEPS[s]}`);
        goTo(s);
        setTimeout(() => { setErrors(es); window.setTimeout(() => focusFirstError(), 320); }, 0);
        return;
      }
    }
    setSending(true);
    window.setTimeout(() => {
      if (resubmit) resubmitProviderApplication(resubmit.verificationId, app);
      else submitProviderApplication(app, password);
      try { localStorage.removeItem(PROVIDER_DRAFT_KEY); } catch { /* ignora */ }
      toast.success(resubmit ? 'Documentos reenviados para análise' : 'Cadastro enviado para análise');
      onSubmitted();
    }, 1100);
  };

  const saveAndExit = () => {
    const r = saveDraft(app, step);
    if (r === 'erro') { toast.error('Não foi possível salvar neste navegador.'); return; }
    toast.success('Cadastro salvo', { description: r === 'sem_fotos' ? 'Salvamos seus dados; as fotos precisarão ser enviadas de novo.' : 'Volte quando quiser e continue de onde parou.' });
    onExit();
  };

  const stepProps = { a: app, set: setApp, errors };
  const progress = ((step + 1) / STEPS.length) * 100;

  return (
    <div className="min-h-dvh w-full bg-canvas flex flex-col">
      {/* cabeçalho + progresso */}
      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur border-b border-line">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <IndispenseLogo size="sm" variant="dark" layout="horizontal" />
            <span className="hidden sm:block text-sm text-muted truncate">· {resubmit ? 'Reenvio de documentos' : 'Cadastro de prestador'}</span>
          </div>
          <div className="flex items-center gap-1">
            {!resubmit && (
              <button type="button" onClick={saveAndExit} className="px-3 py-2 rounded-lg text-sm font-medium text-ink-soft hover:bg-subtle flex items-center gap-1.5 cursor-pointer">
                <Save className="w-4 h-4" /> <span className="hidden sm:inline">Salvar e continuar depois</span><span className="sm:hidden">Salvar</span>
              </button>
            )}
            <button type="button" onClick={onExit} aria-label="Sair do cadastro" className="p-2 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"><X className="w-5 h-5" /></button>
          </div>
        </div>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pb-3">
          <div className="flex items-center justify-between text-xs text-muted mb-1.5">
            <span>Etapa {step + 1} de {STEPS.length} · <span className="text-ink font-medium">{STEPS[step]}</span></span>
            {!isLast && (
              <button type="button" onClick={() => { setApp(a => demoFill(step, a)); setErrors({}); if (step === 0) { setPassword('Demo1234'); setConfirm('Demo1234'); } }} className="flex items-center gap-1 text-brand-ink hover:underline cursor-pointer">
                <Sparkles className="w-3.5 h-3.5" /> Preencher com exemplo (demo)
              </button>
            )}
          </div>
          <div className="h-1.5 rounded-full bg-subtle overflow-hidden" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-label="Progresso do cadastro">
            <motion.div className="h-full bg-brand rounded-full" initial={false} animate={{ width: `${progress}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
          </div>
        </div>
      </header>

      <div ref={scrollRef} className="flex-1">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {draft && (
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mb-6 rounded-xl border border-sky-200 bg-sky-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <History className="w-5 h-5 text-sky-700 shrink-0" />
              <p className="text-sm text-sky-900 flex-1">Você tem um cadastro salvo na etapa {draft.step + 1} ({STEPS[draft.step]}). Quer continuar de onde parou?</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setApp(draft.app); goTo(draft.step); setDraft(null); toast.success('Rascunho recuperado'); }} className="px-3 py-1.5 rounded-lg bg-sky-700 text-white text-sm font-semibold cursor-pointer">Continuar</button>
                <button type="button" onClick={() => { localStorage.removeItem(PROVIDER_DRAFT_KEY); setDraft(null); }} className="px-3 py-1.5 rounded-lg text-sm text-sky-900 hover:bg-sky-100 cursor-pointer">Começar do zero</button>
              </div>
            </motion.div>
          )}
          {resubmit && (resubmit.items?.length || resubmit.message) && (
            <div className="mb-6 rounded-xl border border-purple-200 bg-purple-50 p-4 text-sm text-purple-900">
              <p className="font-semibold">O analista pediu ajuste em: {resubmit.items?.join(', ')}</p>
              {resubmit.message && <p className="mt-1">“{resubmit.message}”</p>}
            </div>
          )}

          <div className="bg-surface rounded-2xl border border-line shadow-xs p-5 sm:p-8 overflow-hidden">
            <AnimatePresence mode="wait" custom={dir} initial={false}>
              <motion.div
                key={step}
                custom={dir}
                initial={{ opacity: 0, x: dir * 32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -32 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              >
                {step === 0 && <StepPersonal {...stepProps} password={password} confirm={confirm} setPassword={setPassword} setConfirm={setConfirm} askPassword={!resubmit} />}
                {step === 1 && <StepBusiness {...stepProps} />}
                {step === 2 && <StepDocument {...stepProps} />}
                {step === 3 && <StepBiometrics {...stepProps} />}
                {step === 4 && <StepExperience {...stepProps} />}
                {step === 5 && <StepCompliance {...stepProps} />}
                {step === 6 && <StepReview {...stepProps} goTo={goTo} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* rodapé fixo */}
      <footer className="sticky bottom-0 z-30 bg-surface/95 backdrop-blur border-t border-line">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <button type="button" onClick={() => (step === 0 ? onExit() : goTo(step - 1))} disabled={sending} className="px-4 py-2.5 rounded-xl text-sm font-medium text-ink-soft hover:bg-subtle flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <ArrowLeft className="w-4 h-4" /> {step === 0 ? 'Cancelar' : 'Voltar'}
          </button>
          <motion.button
            type="button"
            onClick={next}
            disabled={sending}
            whileTap={{ scale: 0.98 }}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white bg-brand hover:bg-brand-hover shadow-md shadow-brand/20 flex items-center gap-2 cursor-pointer disabled:opacity-80"
          >
            {sending ? (
              <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Enviando…</>
            ) : isLast ? (
              <><Send className="w-4 h-4" /> {resubmit ? 'Reenviar para análise' : 'Enviar cadastro'}</>
            ) : (
              <>Continuar <ArrowRight className="w-4 h-4" /></>
            )}
          </motion.button>
        </div>
      </footer>
    </div>
  );
};

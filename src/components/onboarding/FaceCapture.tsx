import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, CameraOff, Upload, Sparkles, ArrowLeft, ArrowRight, Eye, ScanFace } from 'lucide-react';
import { Portal } from '../common/Portal';
import { captureFrame, fileToVerificationFile } from '../../lib/verification';
import { DEMO_SELFIE } from '../../data/verificationSeed';

/** Instruções da prova de vida (simuladas por tempo) */
const STEPS = [
  { text: 'Centralize o rosto no oval', Icon: ScanFace },
  { text: 'Vire levemente para a esquerda', Icon: ArrowLeft },
  { text: 'Agora para a direita', Icon: ArrowRight },
  { text: 'Pisque os olhos', Icon: Eye },
];
const STEP_MS = 1500; // 4 passos ≈ 6 s

type Phase = 'starting' | 'live' | 'error';

export const FaceCapture: React.FC<{
  onClose: () => void;
  onCaptured: (selfieDataUrl: string, method: 'camera' | 'upload' | 'demo') => void;
  /** modo demonstração: roda a prova de vida completa com a selfie de exemplo (sem câmera) */
  demo?: boolean;
}> = ({ onClose, onCaptured, demo = false }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [demoMode, setDemoMode] = useState(demo);
  const [phase, setPhase] = useState<Phase>(demo ? 'live' : 'starting');
  const [error, setError] = useState('');
  const [step, setStep] = useState(0);
  const [progress, setProgress] = useState(0);

  const stop = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  };

  const startDemo = () => { stop(); setDemoMode(true); setStep(0); setProgress(0); setPhase('live'); };

  // abre a câmera frontal (não no modo demo)
  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Este navegador não permite usar a câmera aqui. Envie uma selfie ou use o modo demonstração.');
        setPhase('error');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          await v.play().catch(() => undefined);
        }
        setPhase('live');
      } catch (e) {
        const name = (e as DOMException)?.name;
        setError(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'Você não liberou o acesso à câmera. Tudo bem: libere nas configurações do navegador ou envie uma selfie.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'Não encontramos uma câmera neste aparelho. Envie uma selfie ou use o modo demonstração.'
              : 'Não foi possível abrir a câmera agora. Envie uma selfie ou use o modo demonstração.',
        );
        setPhase('error');
      }
    })();
    return () => { cancelled = true; stop(); };
  }, []);

  // sequência de instruções + anel de progresso
  useEffect(() => {
    if (phase !== 'live') return;
    const started = performance.now();
    const total = STEPS.length * STEP_MS;
    let raf = 0;
    const tick = (t: number) => {
      // o tempo do requestAnimationFrame pode ser um pouco ANTERIOR a `started`: nunca negativo
      const elapsed = Math.max(0, t - started);
      const p = Math.min(1, elapsed / total);
      setProgress(p);
      setStep(Math.min(STEPS.length - 1, Math.max(0, Math.floor(elapsed / STEP_MS))));
      if (p < 1) raf = requestAnimationFrame(tick);
      else {
        const v = videoRef.current;
        const fromCamera = !demoMode && !!v && v.videoWidth > 0;
        const shot = fromCamera ? captureFrame(v!) : DEMO_SELFIE.dataUrl!;
        stop();
        onCaptured(shot, fromCamera ? 'camera' : 'demo');
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { stop(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const { Icon, text } = STEPS[Math.min(STEPS.length - 1, Math.max(0, step))] ?? STEPS[0];

  return (
    <Portal>
      <motion.div
        className="fixed inset-0 z-[90] bg-black text-white flex flex-col"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        role="dialog"
        aria-modal="true"
        aria-label="Verificação facial"
      >
        <div className="relative z-20 flex items-center justify-between px-4 py-3">
          <span className="text-sm font-medium text-white/80">Prova de vida</span>
          <button type="button" onClick={() => { stop(); onClose(); }} aria-label="Fechar" className="p-2 rounded-lg hover:bg-white/10 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {phase !== 'error' ? (
          <div className="relative flex-1 overflow-hidden">
            <video ref={videoRef} playsInline muted className={`absolute inset-0 w-full h-full object-cover -scale-x-100 ${demoMode ? 'hidden' : ''}`} />
            {/* oval: o "buraco" é feito com uma sombra gigante em volta */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative w-[min(68vw,300px)] aspect-[3/4]">
                {demoMode && (
                  // modo demo: a selfie de exemplo "segue" as instruções dentro do oval
                  <div className="absolute inset-0 rounded-[50%] overflow-hidden bg-[#2f3a46]" style={{ perspective: 600 }}>
                    <motion.img
                      src={DEMO_SELFIE.dataUrl}
                      alt=""
                      className="w-full h-full object-cover"
                      animate={
                        step === 1 ? { rotateY: 22, x: -10, scaleY: 1 }
                          : step === 2 ? { rotateY: -22, x: 10, scaleY: 1 }
                            : step === 3 ? { rotateY: 0, x: 0, scaleY: [1, 0.96, 1, 0.96, 1] }
                              : { rotateY: 0, x: 0, scaleY: 1 }
                      }
                      transition={{ duration: step === 3 ? 1.2 : 0.6, ease: 'easeInOut' }}
                    />
                    <span className="absolute top-3 left-1/2 -translate-x-1/2 text-[10px] font-semibold uppercase tracking-wide bg-black/50 px-2 py-0.5 rounded-full">modo demo</span>
                  </div>
                )}
                <div className="absolute inset-0 rounded-[50%] shadow-[0_0_0_200vmax_rgba(0,0,0,0.62)]" />
                <svg className="absolute -inset-3 w-[calc(100%+1.5rem)] h-[calc(100%+1.5rem)]" viewBox="0 0 100 133" aria-hidden="true">
                  <ellipse cx="50" cy="66.5" rx="48" ry="64.5" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="1.6" />
                  {/* anel de progresso: começa no topo e anda no sentido horário (sem rotacionar a elipse) */}
                  <path
                    d="M 50 2 A 48 64.5 0 1 1 49.99 2"
                    fill="none" stroke="#22c55e" strokeWidth="2.4" strokeLinecap="round"
                    pathLength={1} strokeDasharray={`${progress} 1`}
                  />
                </svg>
              </div>
            </div>
            <div className="absolute inset-x-0 bottom-0 z-10 p-6 pb-10 text-center bg-gradient-to-t from-black/80 to-transparent" aria-live="polite">
              {phase === 'starting' ? (
                <p className="text-base text-white/80 flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Abrindo a câmera…
                </p>
              ) : (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={step}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="flex flex-col items-center gap-2"
                  >
                    <motion.span
                      animate={Icon === ArrowLeft ? { x: [0, -8, 0] } : Icon === ArrowRight ? { x: [0, 8, 0] } : Icon === Eye ? { scaleY: [1, 0.1, 1] } : { scale: [1, 1.08, 1] }}
                      transition={{ duration: 0.9, repeat: Infinity }}
                      className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center"
                    >
                      <Icon className="w-6 h-6" />
                    </motion.span>
                    <p className="text-lg font-semibold">{text}</p>
                    <p className="text-xs text-white/60">Passo {step + 1} de {STEPS.length}</p>
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-sm text-center space-y-4">
              <span className="mx-auto w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center"><CameraOff className="w-7 h-7" /></span>
              <h2 className="text-xl font-semibold">Sem acesso à câmera</h2>
              <p className="text-sm text-white/70">{error}</p>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="user"
                className="hidden"
                onChange={async e => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  const vf = await fileToVerificationFile(f, 640).catch(() => null);
                  if (vf?.dataUrl) onCaptured(vf.dataUrl, 'upload');
                }}
              />
              <div className="flex flex-col gap-2 pt-2">
                <button type="button" onClick={() => fileRef.current?.click()} className="w-full px-4 py-3 rounded-xl bg-white text-ink font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4" /> Enviar uma selfie
                </button>
                <button type="button" onClick={startDemo} className="w-full px-4 py-3 rounded-xl border border-white/25 hover:bg-white/10 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer">
                  <Sparkles className="w-4 h-4" /> Modo demo (selfie de exemplo)
                </button>
              </div>
            </div>
          </div>
        )}

        {phase === 'live' && (
          <div className="relative z-20 px-4 pb-4 flex justify-center">
            <button type="button" onClick={() => { stop(); onCaptured(DEMO_SELFIE.dataUrl!, 'demo'); }} className="text-xs text-white/60 hover:text-white underline underline-offset-2 cursor-pointer">
              Pular (modo demo)
            </button>
          </div>
        )}
      </motion.div>
    </Portal>
  );
};

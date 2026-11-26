import React, { Component, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion, type Variants } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { IndispenseLogo } from '../common/IndispenseLogo';
import { CityscapeArt } from '../common/CityscapeArt';
import type { AppUser, ContractJob, ContractorUser, JobStatus, ProviderUser, UserRole } from '../../types';

// A cena 3D (three.js) só é baixada quando a boas-vindas abre
const WelcomeScene = lazy(() => import('./WelcomeScene'));

// entra sozinho ~7 s depois que a cena está pronta: os andares montam (~2,8 s) e as janelas
// terminam de acender (~4,4 s) antes da saída
const AUTO_MS = 7000;
const EXIT_ZOOM_MS = 950;
const NEW_FOR_PROVIDER: JobStatus[] = ['triagem_indispense', 'solicitado', 'em_negociacao'];

const greeting = (h = new Date().getHours()) => (h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite');
const firstName = (name = '') => name.replace(/^(Eng\.?|Engª\.?|Arq\.?|Mestre|Dr\.?|Dra\.?)\s+/i, '').split(' ')[0] || name;
const shortCondo = (name = '') => name.replace(/^Condom[ií]nio\s+/i, '').replace(/^(Edif[ií]cio|Residencial)\s+/i, '');

/** R$ 850 · R$ 1.234,56 — exato, sem arredondar para baixo */
const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: Number.isInteger(v) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(v);

const copyFor = (role: UserRole, user: AppUser, jobs: ContractJob[]) => {
  const first = firstName(user.name);
  if (role === 'contractor') {
    return {
      title: 'Seu condomínio em boas mãos.',
      subtitle: `${greeting()}, ${first} · ${shortCondo((user as ContractorUser).condoName)}`,
    };
  }
  if (role === 'provider') {
    const vs = (user as ProviderUser).verificationStatus;
    if (vs && vs !== 'aprovado') {
      return {
        title: vs === 'ajuste' ? 'Falta só um ajuste.' : vs === 'reprovado' ? 'Cadastro não aprovado.' : 'Seu cadastro está em análise.',
        subtitle: vs === 'ajuste' ? `${first}, reenvie os documentos pedidos pelo analista.` : vs === 'reprovado' ? `${first}, veja o motivo no seu painel.` : `${first}, avisamos assim que for aprovado.`,
      };
    }
    const n = jobs.filter(j => j.providerId === user.id && NEW_FOR_PROVIDER.includes(j.status)).length;
    return {
      title: 'Mais um dia de bons serviços.',
      subtitle: n === 0
        ? `${first}, nenhum chamado novo por enquanto.`
        : `${first}, você tem ${n} ${n === 1 ? 'chamado novo esperando' : 'chamados novos esperando'}.`,
    };
  }
  const held = jobs
    .filter(j => (j.escrowPayment.status === 'retido_escrow' || j.escrowPayment.status === 'em_contestacao') && j.status !== 'cancelado')
    .reduce((s, j) => s + j.escrowPayment.amount, 0);
  return { title: 'Tudo sob controle.', subtitle: `${first}, ${brl(held)} protegidos em custódia agora.` };
};

/**
 * Detecta o WebGL e a "força" da placa de vídeo:
 *  none → sem WebGL (fica a arte em SVG)
 *  low  → renderização por software ou GPU integrada antiga (ex.: Intel HD 4600): cena sem pós-processamento
 *  high → cena completa (Bloom, reflexo)
 */
type GpuTier = 'none' | 'low' | 'high';
const detectGpuTier = (): GpuTier => {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return 'none';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    if (!isWebGL2 || /swiftshader|llvmpipe|software|basic render|microsoft|mesa|intel\(r\) hd graphics|intel hd|gma/i.test(renderer)) return 'low';
    return 'high';
  } catch {
    return 'none';
  }
};

/** Se a cena 3D falhar por qualquer motivo, fica a arte em SVG */
class SceneBoundary extends Component<{ onError: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn('[Boas-vindas] cena 3D indisponível, usando a ilustração.', e); this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const MAX_WAIT_MS = 2500; // espera máxima pela cena antes de começar a contar os 5 s

const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.12, delayChildren: 0.9 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 18, filter: 'blur(10px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.8, ease: [0.22, 1, 0.36, 1] } },
};

export const WelcomeScreen: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { currentUser, currentRole, jobs } = useApp();
  const reduced = !!useReducedMotion();
  const tier = useMemo<GpuTier>(() => (reduced ? 'none' : detectGpuTier()), [reduced]);
  // cena 3D: carregando → pronta (canvas aparece) | falhou/lenta (fica a ilustração)
  const [scene, setScene] = useState<'off' | 'loading' | 'ready' | 'failed'>(tier === 'none' ? 'off' : 'loading');
  const [counting, setCounting] = useState(scene === 'off');
  const [exiting, setExiting] = useState(false);
  const done = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // o texto é calculado uma vez (não muda enquanto a tela está aberta)
  const copy = useMemo(() => (currentUser ? copyFor(currentRole, currentUser, jobs) : null), []); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = () => {
    if (done.current) return;
    done.current = true;
    if (scene === 'ready') {
      setExiting(true); // câmera entra na janela acesa…
      window.setTimeout(onDone, EXIT_ZOOM_MS); // …e o painel aparece com fade
    } else {
      onDone();
    }
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // os 5 s só começam quando há algo bonito na tela (cena pronta, ilustração, ou após 2,5 s)
  useEffect(() => {
    if (scene !== 'loading') setCounting(true);
  }, [scene]);
  useEffect(() => {
    const t = window.setTimeout(() => setCounting(true), MAX_WAIT_MS);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!counting) return;
    const t = window.setTimeout(() => finishRef.current(), AUTO_MS);
    return () => window.clearTimeout(t);
  }, [counting]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); finishRef.current(); }
    };
    window.addEventListener('keydown', onKey);
    buttonRef.current?.focus({ preventScroll: true });
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!currentUser || !copy) return null;

  const failScene = () => setScene(s => (s === 'ready' || s === 'loading' ? 'failed' : s));

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Boas-vindas"
      onClick={finish}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className="fixed inset-0 z-[100] overflow-hidden bg-[#121417] text-white cursor-pointer select-none"
    >
      {/* Fundo em camadas — nunca vazio:
          1) ilustração da cidade (SVG animado, sempre presente)
          2) cena 3D por cima, que só aparece depois de renderizar de verdade */}
      <div className="absolute inset-0" aria-hidden="true">
        <CityscapeArt className="absolute inset-0 w-full h-full" />
        {(scene === 'loading' || scene === 'ready') && (
          <SceneBoundary onError={failScene}>
            <Suspense fallback={null}>
              <div className={`absolute inset-0 transition-opacity duration-700 ${scene === 'ready' ? 'opacity-100' : 'opacity-0'}`}>
                <WelcomeScene
                  exiting={exiting}
                  reduced={reduced}
                  lowTier={tier === 'low'}
                  onReady={() => setScene(s => (s === 'loading' ? 'ready' : s))}
                  onSlow={() => { console.warn('[Boas-vindas] cena 3D lenta nesta máquina, usando a ilustração.'); failScene(); }}
                  onFail={failScene}
                />
              </div>
            </Suspense>
          </SceneBoundary>
        )}
      </div>

      {/* legibilidade do texto (canto inferior esquerdo) + grain */}
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-tr from-black/80 via-black/25 to-transparent" aria-hidden="true" />
      <div className="welcome-grain" aria-hidden="true" />

      {/* Clarão quente no fim do zoom, antes do painel */}
      <motion.div
        className="absolute inset-0 pointer-events-none bg-[#FDBA74]"
        initial={{ opacity: 0 }}
        animate={{ opacity: exiting ? 0.9 : 0 }}
        transition={{ duration: EXIT_ZOOM_MS / 1000, ease: [0.7, 0, 0.84, 0] }}
        aria-hidden="true"
      />

      <motion.div
        variants={stagger}
        initial="hidden"
        animate={exiting ? 'hidden' : 'show'}
        className="relative z-10 h-full w-full flex flex-col justify-between p-6 sm:p-10 lg:p-14"
      >
        <motion.div variants={item}>
          <IndispenseLogo size="md" variant="light" layout="horizontal" />
        </motion.div>

        <div className="max-w-2xl pb-[6vh]">
          <motion.h1
            variants={item}
            className="text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.02] [text-wrap:balance] drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]"
          >
            {copy.title}
          </motion.h1>
          <motion.p variants={item} className="mt-4 sm:mt-5 text-lg sm:text-xl text-white/80 [text-wrap:balance]">
            {copy.subtitle}
          </motion.p>

          <motion.div variants={item} className="mt-8 sm:mt-10 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
            <motion.button
              ref={buttonRef}
              type="button"
              onClick={e => { e.stopPropagation(); finish(); }}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              className="group self-start px-7 py-3.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[15px] font-semibold flex items-center gap-2 shadow-lg shadow-[#EA580C]/30 transition-colors cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
            >
              Entrar no painel <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </motion.button>
            <div className="w-44 space-y-1.5" aria-hidden="true">
              <div className="h-0.5 w-full rounded-full bg-white/15 overflow-hidden">
                <motion.div
                  className="h-full bg-white/70 origin-left"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: counting ? 1 : 0 }}
                  transition={{ duration: counting ? AUTO_MS / 1000 : 0, ease: 'linear' }}
                />
              </div>
              <p className="text-xs text-white/55">entrando automaticamente…</p>
            </div>
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
};

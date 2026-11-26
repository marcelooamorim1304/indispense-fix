import React, { useState } from 'react';
import { motion, useReducedMotion, type Variants } from 'motion/react';
import { Check } from 'lucide-react';
import { IndispenseLogo } from '../common/IndispenseLogo';
import { CityscapeArt } from '../common/CityscapeArt';

const VIDEO_SRC = '/videos/login-bg.mp4';
const POSTER_SRC = '/videos/login-bg.jpg';

const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.12, delayChildren: 0.15 } } };
const rise: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } },
};

export const DEFAULT_FEATURES = [
  'Técnicos avaliados e homologados',
  'Acompanhamento do chamado em tempo real',
  'Pagamento seguro, liberado só após sua aprovação',
];

/**
 * Painel esquerdo do login/cadastro. Fundo em camadas, nunca vazio:
 *  1) cidade ao entardecer animada (SVG, sempre presente)
 *  2) vídeo public/videos/login-bg.mp4 por cima, se existir (entra com fade quando carrega)
 */
export const AuthVisualPanel: React.FC<{
  title?: string;
  subtitle?: string;
  features?: string[];
  children?: React.ReactNode;
}> = ({
  title = 'Manutenção do seu condomínio, sem dor de cabeça.',
  subtitle = 'Encontre técnicos homologados, acompanhe cada serviço em tempo real e pague com segurança.',
  features = DEFAULT_FEATURES,
  children,
}) => {
  const reduced = useReducedMotion();
  const [videoReady, setVideoReady] = useState(false);

  return (
    <div className="relative w-full h-[35vh] min-h-[240px] lg:h-auto lg:min-h-dvh lg:w-1/2 overflow-hidden bg-[#121417] text-white">
      <CityscapeArt className="absolute inset-0 w-full h-full" />
      <video
        key={reduced ? 'still' : 'motion'}
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ${videoReady ? 'opacity-100' : 'opacity-0'}`}
        src={reduced ? `${VIDEO_SRC}#t=0.1` : VIDEO_SRC}
        poster={POSTER_SRC}
        autoPlay={!reduced}
        loop={!reduced}
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
        tabIndex={-1}
        onLoadedData={() => setVideoReady(true)}
        onError={() => setVideoReady(false)}
      />
      {/* legibilidade do texto + leve tom laranja da marca */}
      <div className="absolute inset-0 bg-gradient-to-tr from-black/85 via-black/45 to-black/5" aria-hidden="true" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,var(--color-brand)_0%,transparent_60%)] opacity-20" aria-hidden="true" />

      <motion.div variants={stagger} initial="hidden" animate="show" className="relative z-10 h-full flex flex-col justify-between p-6 sm:p-10 lg:p-16">
        <motion.div variants={rise}>
          <IndispenseLogo size="lg" variant="light" layout="horizontal" />
        </motion.div>

        <div className="max-w-xl space-y-6 lg:space-y-8 lg:my-auto lg:py-10">
          <motion.h1 variants={rise} className="text-2xl sm:text-3xl lg:text-5xl font-bold tracking-tight leading-tight [text-wrap:balance] drop-shadow-sm">
            {title}
          </motion.h1>
          <motion.p variants={rise} className="hidden sm:block text-base lg:text-lg text-white/80 leading-relaxed max-w-lg">
            {subtitle}
          </motion.p>
          <ul className="hidden lg:block space-y-3.5">
            {features.map(f => (
              <motion.li key={f} variants={rise} className="flex items-center gap-3 text-[15px] text-white/90">
                <span className="w-6 h-6 rounded-full bg-brand/90 flex items-center justify-center shrink-0 shadow-sm shadow-black/20">
                  <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
                </span>
                {f}
              </motion.li>
            ))}
          </ul>
          {children}
        </div>

        <motion.p variants={rise} className="hidden lg:block pt-6 border-t border-white/15 text-xs text-white/60">
          © 2026 Indispense Fix · Projeto acadêmico – Unimar
        </motion.p>
      </motion.div>
    </div>
  );
};

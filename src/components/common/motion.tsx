import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, animate, useReducedMotion } from 'motion/react';

/** Entrada suave (fade + leve subida) quando o elemento aparece na tela */
export const Reveal: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
}> = ({ children, delay = 0, className }) => (
  <motion.div
    className={className}
    initial={{ opacity: 0, y: 14 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '0px 0px -40px 0px' }}
    transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1], delay }}
  >
    {children}
  </motion.div>
);

/** Número que conta de 0 até `to` quando entra na tela */
export const CountUp: React.FC<{
  to: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
}> = ({ to, decimals = 0, prefix = '', suffix = '', duration = 1.4 }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [value, setValue] = useState(reduce ? to : 0);
  // anima a partir do último valor mostrado (não volta a zero quando o número muda)
  const last = useRef(0);

  useEffect(() => {
    if (!inView) return;
    if (reduce) { setValue(to); last.current = to; return; }
    const controls = animate(last.current, to, {
      duration,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: v => { setValue(v); last.current = v; },
      // termina exatamente no valor real (sem parar em 849,6 → "849")
      onComplete: () => { setValue(to); last.current = to; },
    });
    return () => { controls.stop(); setValue(to); last.current = to; };
  }, [inView, to, duration, reduce]);

  const text = value.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return <span ref={ref} className="tabular-nums">{prefix}{text}{suffix}</span>;
};

/** Ícone de check animado (círculo + traço) */
export const AnimatedCheck: React.FC<{ size?: number }> = ({ size = 72 }) => (
  <svg width={size} height={size} viewBox="0 0 52 52" aria-hidden="true">
    <circle className="check-circle" cx="26" cy="26" r="24" fill="#ECFDF5" stroke="#10B981" strokeWidth="2" />
    <path className="check-path" d="M15 27 l7.5 7.5 L37 19" fill="none" stroke="#059669" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

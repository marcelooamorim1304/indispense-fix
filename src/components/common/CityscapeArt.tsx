import React, { useMemo } from 'react';

/**
 * Cidade ao entardecer em SVG animado (sem arquivos, sem WebGL).
 * Usada como fundo do login (quando não há vídeo) e como base/fallback da boas-vindas 3D:
 * nunca fica uma tela vazia. Animações (janelas acendendo, luz subindo) respeitam
 * prefers-reduced-motion via CSS.
 */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

export const CityscapeArt: React.FC<{ className?: string; heroX?: number }> = ({ className = '', heroX = 1060 }) => {
  const { far, mid, heroWindows, midWindows, dust } = useMemo(() => {
    const r = seeded(11);
    const far = Array.from({ length: 22 }, (_, i) => ({ x: i * 78 - 20, w: 60 + r() * 50, h: 120 + r() * 220 }));
    const mid = Array.from({ length: 13 }, (_, i) => ({ x: i * 130 - 40, w: 90 + r() * 60, h: 180 + r() * 260 }));
    // prédio principal: 11 andares × 5 colunas
    const heroWindows = Array.from({ length: 11 * 5 }, (_, i) => ({
      col: i % 5, row: Math.floor(i / 5), lit: r() < 0.78, delay: 0.4 + r() * 3.2, warm: r() < 0.15,
    }));
    const midWindows = mid.flatMap((b, bi) =>
      Array.from({ length: Math.floor(b.h / 46) * 3 }, (_, k) => ({
        x: b.x + 16 + (k % 3) * ((b.w - 32) / 3), y: 900 - b.h + 24 + Math.floor(k / 3) * 46, on: r() < 0.35, delay: r() * 6, bi,
      })),
    );
    const dust = Array.from({ length: 26 }, () => ({ x: r() * 1600, y: 500 + r() * 400, s: 1 + r() * 2.2, d: 6 + r() * 8, delay: -r() * 10 }));
    return { far, mid, heroWindows, midWindows, dust };
  }, []);

  const HX = heroX, HW = 300, FLOOR = 46, HTOP = 900 - 120 - 11 * FLOOR;

  return (
    <svg className={className} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="cs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#121417" />
          <stop offset="0.45" stopColor="#2a2220" />
          <stop offset="0.78" stopColor="#7a3412" />
          <stop offset="1" stopColor="#c2541a" />
        </linearGradient>
        <radialGradient id="cs-sun" cx="0.62" cy="1" r="0.55">
          <stop offset="0" stopColor="#FDBA74" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FDBA74" stopOpacity="0" />
        </radialGradient>
        <filter id="cs-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <linearGradient id="cs-ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a1412" />
          <stop offset="1" stopColor="#0c0b0b" />
        </linearGradient>
      </defs>

      <rect width="1600" height="900" fill="url(#cs-sky)" />
      <rect width="1600" height="900" fill="url(#cs-sun)" />

      {/* skyline distante */}
      <g fill="#2b2523" opacity="0.85">
        {far.map((b, i) => <rect key={i} x={b.x} y={900 - 120 - b.h} width={b.w} height={b.h} />)}
      </g>

      {/* prédios médios com algumas janelas */}
      <g className="cs-drift">
        <g fill="#1c1a1a">
          {mid.map((b, i) => (i === 8 || i === 9 ? null : <rect key={i} x={b.x} y={900 - 60 - b.h} width={b.w} height={b.h + 60} />))}
        </g>
        <g>
          {midWindows.filter(w => w.bi !== 8 && w.bi !== 9).map((w, i) => (
            <rect key={i} x={w.x} y={w.y - 60} width="14" height="20" rx="1.5" fill="#FDBA74"
              className={w.on ? 'cs-twinkle' : undefined} style={{ opacity: w.on ? 0.75 : 0.06, animationDelay: `${w.delay}s` }} />
          ))}
        </g>
      </g>

      {/* prédio principal (portaria acesa, varandas, caixa d'água) */}
      <g>
        <rect x={HX - 12} y={HTOP - 30} width="110" height="34" fill="#cfc8bf" opacity="0.9" />
        <rect x={HX + 190} y={HTOP - 54} width="64" height="58" rx="8" fill="#e7e1d8" opacity="0.9" />
        <rect x={HX - 10} y={HTOP} width={HW + 20} height={11 * FLOOR + 12} fill="#2a3038" />
        {Array.from({ length: 11 }, (_, row) => (
          <g key={row}>
            <rect x={HX - 16} y={HTOP + row * FLOOR + FLOOR - 4} width={HW + 32} height="5" fill="#d9d2c7" opacity="0.85" />
            <rect x={HX + 20} y={HTOP + row * FLOOR + FLOOR - 16} width={HW - 40} height="12" fill="#9fb4c4" opacity="0.18" />
          </g>
        ))}
        <g filter="url(#cs-glow)">
          {heroWindows.map((w, i) => (
            <rect key={i}
              x={HX + 14 + w.col * 56} y={HTOP + w.row * FLOOR + 8} width="40" height="26" rx="2"
              fill={w.warm ? '#EA580C' : '#FDBA74'}
              className={w.lit ? 'cs-light' : undefined}
              style={{ opacity: w.lit ? undefined : 0.07, animationDelay: `${w.delay}s` }} />
          ))}
        </g>
        <rect x={HX + 10} y={900 - 120} width={HW - 20} height="70" fill="#FDBA74" opacity="0.55" filter="url(#cs-glow)" />
        <rect x={HX + 90} y={900 - 128} width="120" height="10" fill="#e7e1d8" />
      </g>

      {/* chão com reflexo */}
      <rect y="780" width="1600" height="120" fill="url(#cs-ground)" />
      <rect x={HX + 10} y="790" width={HW - 20} height="90" fill="#FDBA74" opacity="0.08" />

      {/* poeira de luz subindo */}
      <g fill="#FDBA74">
        {dust.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r={d.s} className="cs-dust" style={{ animationDuration: `${d.d}s`, animationDelay: `${d.delay}s` }} />
        ))}
      </g>
    </svg>
  );
};

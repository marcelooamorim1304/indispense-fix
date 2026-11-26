// Rolagem suave do site inteiro (Lenis).
// Modais, gavetas e listas com rolagem própria continuam com a rolagem nativa,
// senão a roda do mouse rolaria a página por trás deles.
import { useEffect } from 'react';
import Lenis from 'lenis';

let lenis: Lenis | null = null;

const SCROLL_AREAS = '[role="dialog"], [data-lenis-prevent], .overflow-y-auto, .overflow-auto, .overflow-y-scroll';

export const useSmoothScroll = () => {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    lenis = new Lenis({
      autoRaf: true,
      lerp: 0.12,
      wheelMultiplier: 1,
      anchors: true,
      prevent: node => !!node.closest?.(SCROLL_AREAS),
    });
    return () => {
      lenis?.destroy();
      lenis = null;
    };
  }, []);
};

/** Volta ao topo usando o Lenis quando ele estiver ativo */
export const scrollToTop = (immediate = false) => {
  if (lenis) lenis.scrollTo(0, { immediate, duration: 0.8 });
  else window.scrollTo({ top: 0, behavior: immediate ? 'auto' : 'smooth' });
};

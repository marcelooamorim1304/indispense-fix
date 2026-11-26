import React from 'react';
import { createPortal } from 'react-dom';

/**
 * Renderiza o modal direto no <body>: o overlay cobre a tela inteira mesmo quando
 * algum ancestral tem transform/filter/opacity animados (que "prendem" o position: fixed)
 * e fica acima do header. Sem efeitos colaterais: componentes que retornam null quando
 * fechados podem ficar sempre dentro do Portal.
 */
export const Portal: React.FC<{ children: React.ReactNode }> = ({ children }) =>
  typeof document === 'undefined' ? null : createPortal(children, document.body);

/**
 * Depois de uma validação com erro: rola até o primeiro campo inválido (ou mensagem de erro)
 * e coloca o foco nele. Espera o React pintar as mensagens antes (2 frames).
 */
export const focusFirstError = (root: ParentNode | null = document) => {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const scope = root ?? document;
      const field = scope.querySelector<HTMLElement>('[aria-invalid="true"]');
      const alert = scope.querySelector<HTMLElement>('[role="alert"]');
      // o que aparecer primeiro na página
      const target = field && alert
        ? (field.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_PRECEDING ? alert : field)
        : field ?? alert;
      if (!target) return;
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      // foca o campo; se o alvo for a mensagem, foca o controle mais próximo dela
      const focusable =
        (target.matches('input,select,textarea,button') ? target : null) ??
        target.closest('div,label,section,fieldset')?.querySelector<HTMLElement>('input:not([type=hidden]):not([disabled]),select,textarea') ??
        null;
      focusable?.focus({ preventScroll: true });
    }),
  );
};

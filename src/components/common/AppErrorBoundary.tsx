import React, { Component } from 'react';

/** Rede de segurança: um erro inesperado nunca deixa a tela em branco durante a apresentação. */
export class AppErrorBoundary extends Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[Indispense Fix] erro inesperado na interface:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-dvh flex items-center justify-center bg-canvas p-6">
        <div className="max-w-md w-full bg-surface border border-line rounded-2xl p-8 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-ink">Algo não saiu como esperado</h1>
          <p className="text-sm text-muted mt-2">Seus dados estão salvos. Recarregue a página para continuar de onde parou.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold cursor-pointer"
          >
            Recarregar a página
          </button>
        </div>
      </div>
    );
  }
}

import React from 'react';
import { HephaestusLogo } from './HephaestusLogo';

interface FooterProps {
  onOpenSpecsModal?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenSpecsModal }) => {
  return (
    <footer className="bg-surface border-t border-line mt-16 text-muted">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
        <div className="flex items-center gap-4">
          <HephaestusLogo size="sm" variant="dark" showTagline={false} />
        </div>

        <p className="text-center text-xs">
          © 2026 Indispense Fix · Projeto acadêmico — Fábrica de Projetos VI
        </p>

        {onOpenSpecsModal && (
          <button
            type="button"
            onClick={onOpenSpecsModal}
            className="text-xs font-medium text-ink-soft hover:text-brand-ink transition-colors cursor-pointer"
          >
            Sobre o projeto
          </button>
        )}
      </div>
    </footer>
  );
};

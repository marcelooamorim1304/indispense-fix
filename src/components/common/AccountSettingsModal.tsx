import React, { useEffect } from 'react';
import { Portal } from './Portal';
import { useApp } from '../../context/AppContext';
import { X, ShieldCheck } from 'lucide-react';
import { ContractorUser, ProviderUser } from '../../types';

interface AccountSettingsModalProps {
  onClose: () => void;
}

const Field: React.FC<{ label: string; value?: React.ReactNode }> = ({ label, value }) => (
  <div className="py-2.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-0.5 sm:gap-4">
    <dt className="text-sm text-muted shrink-0">{label}</dt>
    <dd className="text-sm text-ink sm:text-right">{value || '—'}</dd>
  </div>
);

const AccountSettingsModalInner: React.FC<AccountSettingsModalProps> = ({ onClose }) => {
  const { currentUser, currentRole } = useApp();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!currentUser) return null;

  const contractor = currentUser as ContractorUser;
  const provider = currentUser as ProviderUser;
  const roleLabel = currentRole === 'admin' ? 'Administrador' : currentRole === 'provider' ? 'Prestador' : 'Síndico';
  const initials = currentUser.name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm anim-fade" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Minha conta"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg bg-surface rounded-2xl shadow-xl border border-line overflow-hidden anim-pop"
      >
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">Minha conta</h2>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-accent text-white flex items-center justify-center font-semibold text-sm shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink truncate">{currentUser.name}</p>
              <p className="text-sm text-muted truncate">{currentUser.email}</p>
            </div>
            <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-subtle text-ink-soft border border-line shrink-0">
              {roleLabel}
            </span>
          </div>

          <dl className="divide-y divide-line border-y border-line">
            <Field label="Telefone" value={currentUser.phone} />
            <Field label="CPF / CNPJ" value={<span className="font-mono">{currentUser.document || '—'}</span>} />
            {currentRole === 'contractor' && (
              <>
                <Field label="Condomínio" value={contractor.condoName} />
                <Field label="Endereço" value={contractor.condoAddress} />
                <Field label="Cargo" value={contractor.position} />
              </>
            )}
            {currentRole === 'provider' && (
              <>
                <Field label="Empresa" value={`${provider.tradeName} (${provider.companyName})`} />
                <Field label="Especialidades" value={provider.categories?.join(', ')} />
                <Field label="Cidade" value={provider.city ? `${provider.city} - ${provider.state}` : undefined} />
              </>
            )}
            {currentRole === 'admin' && <Field label="Acesso" value="Administração completa da plataforma" />}
          </dl>

          <div className="flex items-center justify-between gap-3 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Dados protegidos conforme a LGPD
            </span>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/** Sempre renderizado no <body> (ver Portal) */
export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = (props) => <Portal><AccountSettingsModalInner {...props} /></Portal>;

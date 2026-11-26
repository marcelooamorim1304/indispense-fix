import React from 'react';
import { CloudOff } from 'lucide-react';
import { useApp } from '../../context/AppContext';

/**
 * Aviso discreto quando o Supabase não responde: a demo segue com os dados do
 * navegador. Some sozinho quando a conexão volta. (Nada aparece no modo normal.)
 */
export const DataStatusPill: React.FC = () => {
  const { dataStatus, currentUser } = useApp();
  if (dataStatus.mode !== 'offline' || !currentUser) return null;
  return (
    <div
      role="status"
      className="fixed left-4 bottom-4 z-[60] flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50/95 px-3 py-1.5 text-xs font-medium text-amber-800 shadow-sm backdrop-blur print:hidden"
      title="Sem conexão com o servidor. Os dados ficam salvos neste navegador e sobem quando a conexão voltar."
    >
      <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
      Offline · salvando neste navegador
    </div>
  );
};

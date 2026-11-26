import React, { useState } from 'react';
import { FileText, Camera, Loader2, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { displayFileName, isStorageRef } from '../../data/mappers';
import { openStoredFile } from '../../data/supabaseRepo';

/**
 * Anexo (laudo, foto). Se o arquivo está no Supabase Storage, o clique abre um
 * link assinado (válido por 10 min); senão é só o nome.
 */
export const StoredFileChip: React.FC<{ file: string; kind?: 'doc' | 'photo'; className?: string }> = ({ file, kind = 'doc', className = '' }) => {
  const [opening, setOpening] = useState(false);
  const Icon = kind === 'photo' ? Camera : FileText;
  const base = `inline-flex items-center gap-1.5 text-xs border rounded-md px-2 py-1 ${className || 'bg-subtle border-line text-ink-soft'}`;

  if (!isStorageRef(file)) {
    return <span className={base}><Icon className="w-3.5 h-3.5 text-muted" /> {file}</span>;
  }

  const open = async () => {
    if (opening) return;
    setOpening(true);
    // abre a aba já no clique (bloqueador de pop-up) e aponta para o link quando ele chegar
    const tab = window.open('', '_blank');
    const url = await openStoredFile(file).catch(() => undefined);
    setOpening(false);
    if (url && tab) tab.location.href = url;
    else {
      tab?.close();
      toast.error('Não foi possível abrir o arquivo', { description: 'Sem permissão ou sem conexão.' });
    }
  };

  return (
    <button type="button" onClick={open} className={`${base} hover:border-line-strong hover:text-ink cursor-pointer`} title="Abrir arquivo">
      {opening ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Icon className="w-3.5 h-3.5 text-muted" />}
      {displayFileName(file)}
      <ExternalLink className="w-3 h-3 text-faint" aria-hidden="true" />
    </button>
  );
};

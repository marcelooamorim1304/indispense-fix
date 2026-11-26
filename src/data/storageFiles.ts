// ---------------------------------------------------------------------------
// Arquivos no Supabase Storage: documento, selfie, comprovantes, laudos e
// portfólio. No banco fica só o caminho "<user_id>/<pasta>/<arquivo>".
// Buckets: documentos (privado), laudos (privado), portfolio (público).
// Usado pelo app e pelo seed.
// ---------------------------------------------------------------------------
import type { SupabaseClient } from '@supabase/supabase-js';

export type Bucket = 'documentos' | 'laudos' | 'portfolio';

/** data URL (base64 ou texto, ex.: SVG) → bytes + tipo */
export const dataUrlToBlob = (dataUrl: string): { bytes: Uint8Array; type: string } | null => {
  const m = /^data:([^;,]+)?((?:;[^;,]+)*?),(.*)$/s.exec(dataUrl);
  if (!m) return null;
  const type = m[1] || 'application/octet-stream';
  const isB64 = /;base64/i.test(m[2] ?? '');
  if (isB64) {
    const bin = atob(m[3]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, type };
  }
  return { bytes: new TextEncoder().encode(decodeURIComponent(m[3])), type };
};

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'application/pdf': 'pdf',
};

/** Nome de arquivo seguro para o Storage (sem acentos/espaços), com extensão coerente com o tipo */
export const safeFileName = (name: string, type?: string) => {
  const base = name
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'arquivo';
  const ext = (type && EXT[type]) || (name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() ?? 'bin');
  return `${base}.${ext}`;
};

/** Arquivo ilustrativo para anexos "de exemplo" da demo (sem arquivo real escolhido) */
export const placeholderDataUrl = (name: string) => {
  if (/\.pdf$/i.test(name)) {
    const pdf = `%PDF-1.4\n% Documento de demonstração: ${name.replace(/[^\w.-]/g, '_')}\n%%EOF\n`;
    return `data:application/pdf;base64,${btoa(pdf)}`;
  }
  const label = name.replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#f3f4f6"/><text x="320" y="200" text-anchor="middle" font-family="Arial" font-size="24" fill="#374151">${label}</text><text x="320" y="240" text-anchor="middle" font-family="Arial" font-size="16" fill="#b42318">EXEMPLO PARA DEMONSTRAÇÃO</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

/** Envia um arquivo (data URL ou File) e devolve o caminho salvo */
export const uploadFile = async (
  sb: SupabaseClient,
  bucket: Bucket,
  ownerUuid: string,
  folder: string,
  name: string,
  source: string | Blob,
): Promise<string> => {
  let body: Blob | Uint8Array;
  let contentType: string;
  if (typeof source === 'string') {
    const parsed = dataUrlToBlob(source);
    if (!parsed) throw new Error('arquivo inválido');
    body = parsed.bytes;
    contentType = parsed.type;
  } else {
    body = source;
    contentType = source.type || 'application/octet-stream';
  }
  const path = `${ownerUuid}/${folder}/${safeFileName(name, contentType)}`;
  const { error } = await sb.storage.from(bucket).upload(path, body, { contentType, upsert: true });
  if (error) throw error;
  return path;
};

/** Link para abrir o arquivo: público no portfólio, assinado (1 h) nos privados */
export const fileUrl = async (sb: SupabaseClient, bucket: Bucket, path: string, expiresIn = 3600): Promise<string | undefined> => {
  if (!path) return undefined;
  if (bucket === 'portfolio') return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, expiresIn);
  return error ? undefined : data.signedUrl;
};

/** Vários links assinados de uma vez (menos idas ao servidor) */
export const signedUrls = async (sb: SupabaseClient, bucket: Exclude<Bucket, 'portfolio'>, paths: string[], expiresIn = 3600) => {
  const out = new Map<string, string>();
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return out;
  const { data } = await sb.storage.from(bucket).createSignedUrls(unique, expiresIn);
  for (const d of data ?? []) if (d.path && d.signedUrl) out.set(d.path, d.signedUrl);
  return out;
};

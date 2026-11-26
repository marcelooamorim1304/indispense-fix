// ---------------------------------------------------------------------------
// Implementação localStorage da camada de dados (VITE_USE_SUPABASE=false, ou
// queda automática quando o Supabase não responde).
//
// Senhas: NUNCA em texto. Contas criadas só neste navegador guardam um hash
// SHA-256 com sal (a chave antiga indispense_credentials_v4, que tinha a senha
// em texto, é apagada na primeira carga).
// ---------------------------------------------------------------------------
import type { UserRole } from '../types';

// v4: dados de demo com datas relativas a hoje (versões antigas são descartadas)
export const STORAGE_KEYS = {
  CURRENT_USER: 'indispense_user_v4',
  PROVIDERS: 'indispense_providers_v4',
  CONTRACTORS: 'indispense_contractors_v4',
  SERVICES: 'indispense_services_v4',
  AVAILABILITY: 'indispense_avail_v4',
  JOBS: 'indispense_jobs_v4',
  MESSAGES: 'indispense_messages_v4',
  NOTIFS: 'indispense_notifs_v4',
  REVIEWS: 'indispense_reviews_v4',
  // v5: só hash da senha (a v4 guardava a senha em texto)
  CREDENTIALS: 'indispense_credentials_v5',
  // v5: cadastros de demo com validação cruzada (documento × dados informados)
  VERIFICATIONS: 'indispense_verifications_v5',
  PROVIDER_DRAFT: 'indispense_provider_draft_v4',
  /** login feito sem servidor (queda para o navegador) — mantém a pessoa logada offline */
  OFFLINE_LOGIN: 'indispense_offline_login',
};

export const loadJSON = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

export const saveJSON = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.warn(`[Dados] não foi possível salvar "${key}" neste navegador`, e);
    return false;
  }
};

export const removeKey = (key: string) => {
  try { localStorage.removeItem(key); } catch { /* ignora */ }
};

// --------------------------------------------------------------- SHA-256 ------
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** SHA-256 síncrono (o login local precisa responder na hora) */
export const sha256 = (text: string): string => {
  const msg = new TextEncoder().encode(text);
  const len = msg.length;
  const total = (((len + 9) >> 6) + 1) << 6;
  const buf = new Uint8Array(total);
  buf.set(msg);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(total - 8, Math.floor((len * 8) / 0x100000000));
  view.setUint32(total - 4, (len * 8) >>> 0);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return Array.from(H, x => x.toString(16).padStart(8, '0')).join('');
};

// ------------------------------------------------------------- credenciais ----
interface StoredCredential { email: string; salt: string; hash: string; role: UserRole; userId: string }

const hashOf = (salt: string, email: string, password: string) => sha256(`${salt}:${email.toLowerCase()}:${password}`);
const newSalt = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

/** Apaga as senhas em texto da versão antiga (v4) — as contas antigas viram hash */
const migrateLegacyCredentials = () => {
  try {
    const raw = localStorage.getItem('indispense_credentials_v4');
    if (!raw) return;
    const old = JSON.parse(raw) as Array<{ email: string; password?: string; role: UserRole; userId: string }>;
    const list = loadJSON<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, []);
    for (const c of old) {
      if (!c.password || list.some(x => x.email === c.email.toLowerCase())) continue;
      const salt = newSalt();
      list.push({ email: c.email.toLowerCase(), salt, hash: hashOf(salt, c.email, c.password), role: c.role, userId: c.userId });
    }
    saveJSON(STORAGE_KEYS.CREDENTIALS, list);
    localStorage.removeItem('indispense_credentials_v4');
  } catch {
    removeKey('indispense_credentials_v4');
  }
};
migrateLegacyCredentials();

export const saveLocalCredential = (email: string, password: string, role: UserRole, userId: string) => {
  const e = email.trim().toLowerCase();
  const salt = newSalt();
  const list = loadJSON<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, []).filter(c => c.email !== e);
  list.push({ email: e, salt, hash: hashOf(salt, e, password), role, userId });
  saveJSON(STORAGE_KEYS.CREDENTIALS, list);
};

/** null = conta não existe neste navegador; 'senha' = existe mas a senha não confere */
export const checkLocalCredential = (email: string, password: string): { role: UserRole; userId: string } | 'senha' | null => {
  const e = email.trim().toLowerCase();
  const c = loadJSON<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, []).find(x => x.email === e);
  if (!c) return null;
  return hashOf(c.salt, e, password) === c.hash ? { role: c.role, userId: c.userId } : 'senha';
};

/** troca o id de uma conta local (quando ela ganha o uuid do Supabase) */
export const rekeyLocalCredential = (oldId: string, newId: string) => {
  const list = loadJSON<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, []);
  if (!list.some(c => c.userId === oldId)) return;
  saveJSON(STORAGE_KEYS.CREDENTIALS, list.map(c => (c.userId === oldId ? { ...c, userId: newId } : c)));
};

// ---------------------------------------------------------------------------
// Ids: o app usa ids legíveis ("job-201", "user-provider-1"); o banco usa uuid.
// uuidFrom() gera SEMPRE o mesmo uuid para o mesmo id do app — o seed e o
// navegador chegam ao mesmo valor sem precisar de tabela de tradução.
// Contas criadas pelo Supabase Auth já nascem com uuid: nesse caso o id do app
// É o próprio uuid.
// ---------------------------------------------------------------------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string | null | undefined): s is string => !!s && UUID_RE.test(s);

/** Hash de 128 bits (cyrb128) — determinístico, sem dependências, igual no Node e no navegador */
const cyrb128 = (str: string): [number, number, number, number] => {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4; h2 ^= h1; h3 ^= h1; h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
};

const hex8 = (n: number) => n.toString(16).padStart(8, '0');

/** uuid estável a partir de um id do app (formato v5: versão 5, variante RFC 4122) */
export const uuidFrom = (appId: string): string => {
  if (isUuid(appId)) return appId.toLowerCase();
  const [a, b, c, d] = cyrb128(`indispense-fix:${appId}`);
  const h = hex8(a) + hex8(b) + hex8(c) + hex8(d);
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

// ------------------------- caminho inverso (uuid → app) ------------------------
const reverse = new Map<string, string>();

/** Registra ids do app conhecidos, para traduzir uuids vindos do banco de volta */
export const registerAppIds = (ids: Iterable<string>) => {
  for (const id of ids) if (id && !isUuid(id)) reverse.set(uuidFrom(id), id);
};

/** uuid do banco → id usado nas telas (o próprio uuid, se não for um id conhecido) */
export const appIdFrom = (uuid: string | null | undefined): string => {
  if (!uuid) return '';
  return reverse.get(uuid.toLowerCase()) ?? uuid;
};

// ------------------------------- ids derivados --------------------------------
export const condoIdOf = (contractorAppId: string) => uuidFrom(`condo:${contractorAppId}`);
export const paymentIdOf = (jobAppId: string) => uuidFrom(`pay:${jobAppId}`);
export const disputeIdOf = (jobAppId: string) => uuidFrom(`disp:${jobAppId}`);
export const laudoIdOf = (jobAppId: string) => uuidFrom(`laudo:${jobAppId}`);
export const reviewIdOf = (reviewAppId: string) => uuidFrom(`rev:${reviewAppId}`);
export const verificationIdOf = (verAppId: string) => uuidFrom(`ver:${verAppId}`);
export const serviceIdOf = (serviceAppId: string) => uuidFrom(`srv:${serviceAppId}`);

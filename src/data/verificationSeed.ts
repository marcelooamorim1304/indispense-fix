// ---------------------------------------------------------------------------
// Fila de verificação da demo: 3 cadastros com imagens ILUSTRATIVAS geradas em
// código (SVG) — nenhum documento real. Datas relativas a hoje.
//  1) Juliana Prado (Elétrica) ........ tudo certo → aprovar ao vivo
//  2) Marcos Teixeira (Pintura) ....... NR-35 vencida → "Solicitar ajuste"
//  3) Paulo Henrique Lima (Hidráulica)  documento ilegível → reprovar
// ---------------------------------------------------------------------------
import type { ProviderUser, ProviderVerification, VerificationFile } from '../types';

const svgUrl = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
const img = (name: string, svg: string): VerificationFile => ({ name, kind: 'image', dataUrl: svgUrl(svg) });

// ------------------------- documentos fictícios válidos -----------------------
const cpfFrom = (base9: string) => {
  const d = base9.split('').map(Number);
  const dv = (len: number) => {
    const s = d.slice(0, len).reduce((acc, n, i) => acc + n * (len + 1 - i), 0);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  d.push(dv(9));
  d.push(dv(10));
  const x = d.join('');
  return `${x.slice(0, 3)}.${x.slice(3, 6)}.${x.slice(6, 9)}-${x.slice(9)}`;
};
const cnpjFrom = (base12: string) => {
  const d = base12.split('').map(Number);
  const dv = (w: number[]) => {
    const r = w.reduce((s, wi, i) => s + d[i] * wi, 0) % 11;
    return r < 2 ? 0 : 11 - r;
  };
  d.push(dv([5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]));
  d.push(dv([6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]));
  const x = d.join('');
  return `${x.slice(0, 2)}.${x.slice(2, 5)}.${x.slice(5, 8)}/${x.slice(8, 12)}-${x.slice(12)}`;
};

// --------------------------------- ilustrações -------------------------------
const face = (cx: number, cy: number, r: number, skin: string, hair: string) => `
  <circle cx="${cx}" cy="${cy + r * 1.9}" r="${r * 1.35}" fill="#3f4a56"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${skin}"/>
  <path d="M${cx - r} ${cy - r * 0.1} Q${cx - r * 0.9} ${cy - r * 1.25} ${cx} ${cy - r * 1.05} Q${cx + r * 0.95} ${cy - r * 1.2} ${cx + r} ${cy - r * 0.1} Q${cx + r * 0.6} ${cy - r * 0.6} ${cx} ${cy - r * 0.55} Q${cx - r * 0.6} ${cy - r * 0.6} ${cx - r} ${cy - r * 0.1}Z" fill="${hair}"/>
  <circle cx="${cx - r * 0.35}" cy="${cy + r * 0.05}" r="${r * 0.08}" fill="#2b2b2b"/>
  <circle cx="${cx + r * 0.35}" cy="${cy + r * 0.05}" r="${r * 0.08}" fill="#2b2b2b"/>
  <path d="M${cx - r * 0.3} ${cy + r * 0.45} Q${cx} ${cy + r * 0.62} ${cx + r * 0.3} ${cy + r * 0.45}" stroke="#7a4b3a" stroke-width="${r * 0.07}" fill="none" stroke-linecap="round"/>`;

const docSvg = (o: { kind: 'rg' | 'cnh'; side: 'frente' | 'verso'; name: string; cpf: string; birth: string; skin: string; hair: string; blurred?: boolean }) => {
  const bg = o.kind === 'cnh' ? '#e8f1e4' : '#e6eef6';
  const band = o.kind === 'cnh' ? '#2f6b3a' : '#2b4c7e';
  const title = o.kind === 'cnh' ? 'CARTEIRA DE HABILITAÇÃO — ILUSTRATIVA' : 'IDENTIDADE — ILUSTRATIVA';
  const body = o.side === 'frente'
    ? `<rect x="40" y="110" width="200" height="250" rx="10" fill="#fff" stroke="#c9d3dc"/>
       ${face(140, 210, 52, o.skin, o.hair)}
       <text x="270" y="140" font-size="18" fill="#556">NOME</text>
       <text x="270" y="168" font-size="26" font-weight="700" fill="#1f2937">${o.name.toUpperCase()}</text>
       <text x="270" y="215" font-size="18" fill="#556">CPF</text>
       <text x="270" y="243" font-size="24" font-family="monospace" fill="#1f2937">${o.cpf}</text>
       <text x="270" y="290" font-size="18" fill="#556">NASCIMENTO</text>
       <text x="270" y="318" font-size="24" fill="#1f2937">${o.birth}</text>
       <rect x="270" y="345" width="280" height="14" rx="3" fill="#c9d3dc"/>`
    : `<text x="40" y="150" font-size="18" fill="#556">FILIAÇÃO</text>
       <rect x="40" y="165" width="520" height="14" rx="3" fill="#c9d3dc"/>
       <rect x="40" y="190" width="420" height="14" rx="3" fill="#c9d3dc"/>
       <text x="40" y="245" font-size="18" fill="#556">NATURALIDADE</text>
       <text x="40" y="273" font-size="24" fill="#1f2937">MARÍLIA - SP</text>
       <rect x="560" y="110" width="250" height="250" rx="8" fill="#fff" stroke="#c9d3dc"/>
       ${Array.from({ length: 12 }, (_, i) => `<rect x="${585 + (i % 4) * 52}" y="${135 + Math.floor(i / 4) * 70}" width="40" height="40" fill="${(i * 7) % 3 ? '#1f2937' : '#fff'}"/>`).join('')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="856" height="540" viewBox="0 0 856 540" font-family="Arial, sans-serif">
    ${o.blurred ? '<defs><filter id="b"><feGaussianBlur stdDeviation="9"/></filter></defs><g filter="url(#b)">' : '<g>'}
    <rect width="856" height="540" rx="28" fill="${bg}"/>
    <rect width="856" height="80" rx="28" fill="${band}"/><rect y="50" width="856" height="30" fill="${band}"/>
    <text x="40" y="52" font-size="26" font-weight="700" fill="#fff">${title}</text>
    ${body}
    <text x="428" y="470" text-anchor="middle" font-size="22" font-weight="700" fill="#b42318" opacity="0.55">EXEMPLO PARA DEMONSTRAÇÃO · SEM VALOR LEGAL</text>
    </g></svg>`;
};

const selfieSvg = (skin: string, hair: string, bg: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="600" viewBox="0 0 480 600">
  <rect width="480" height="600" fill="${bg}"/>${face(240, 260, 120, skin, hair)}
  <text x="240" y="580" text-anchor="middle" font-family="Arial" font-size="18" fill="#ffffff" opacity="0.7">selfie ilustrativa</text></svg>`;

const certSvg = (type: string, name: string, until: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="636" viewBox="0 0 900 636" font-family="Georgia, serif">
  <rect width="900" height="636" fill="#fffdf7"/><rect x="24" y="24" width="852" height="588" fill="none" stroke="#b8860b" stroke-width="6"/>
  <text x="450" y="140" text-anchor="middle" font-size="44" fill="#7a5c12">CERTIFICADO</text>
  <text x="450" y="200" text-anchor="middle" font-size="22" fill="#555">Certificamos que</text>
  <text x="450" y="260" text-anchor="middle" font-size="36" font-weight="700" fill="#1f2937">${name}</text>
  <text x="450" y="320" text-anchor="middle" font-size="24" fill="#333">concluiu o treinamento</text>
  <text x="450" y="370" text-anchor="middle" font-size="28" font-weight="700" fill="#1f2937">${type}</text>
  <text x="450" y="440" text-anchor="middle" font-size="22" fill="#555">Válido até ${until}</text>
  <text x="450" y="560" text-anchor="middle" font-family="Arial" font-size="18" fill="#b42318" opacity="0.6">EXEMPLO PARA DEMONSTRAÇÃO · SEM VALOR LEGAL</text></svg>`;

const workSvg = (label: string, hue: number, kind: 'painel' | 'parede' | 'cano') => {
  const obj = kind === 'painel'
    ? `<rect x="170" y="90" width="300" height="300" rx="10" fill="#d7dbe0" stroke="#8b939c" stroke-width="6"/>${Array.from({ length: 10 }, (_, i) => `<rect x="${200 + (i % 5) * 52}" y="${130 + Math.floor(i / 5) * 120}" width="36" height="80" rx="4" fill="${i % 3 ? '#2b3440' : '#e86a1a'}"/>`).join('')}`
    : kind === 'parede'
      ? `<rect x="80" y="60" width="480" height="360" fill="hsl(${hue},35%,82%)"/><rect x="80" y="60" width="240" height="360" fill="hsl(${hue},45%,62%)"/><rect x="300" y="300" width="60" height="120" fill="#8a6b4f"/>`
      : `<rect x="60" y="210" width="520" height="40" rx="20" fill="#9aa5b1"/><rect x="290" y="90" width="40" height="160" rx="18" fill="#9aa5b1"/><circle cx="310" cy="230" r="34" fill="#6b7785"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480" font-family="Arial">
    <rect width="640" height="480" fill="hsl(${hue},20%,92%)"/>${obj}
    <rect y="430" width="640" height="50" fill="rgba(0,0,0,0.55)"/><text x="20" y="463" font-size="22" fill="#fff">${label}</text></svg>`;
};

const paperSvg = (title: string, lines: string[]) => `<svg xmlns="http://www.w3.org/2000/svg" width="620" height="820" viewBox="0 0 620 820" font-family="Arial">
  <rect width="620" height="820" fill="#fff"/><rect x="40" y="40" width="540" height="70" fill="#eef2f6"/>
  <text x="60" y="85" font-size="26" font-weight="700" fill="#1f2937">${title}</text>
  ${lines.map((l, i) => `<text x="60" y="${170 + i * 44}" font-size="20" fill="#374151">${l}</text>`).join('')}
  ${Array.from({ length: 6 }, (_, i) => `<rect x="60" y="${460 + i * 34}" width="${480 - (i % 3) * 70}" height="12" rx="3" fill="#e5e7eb"/>`).join('')}
  <text x="310" y="780" text-anchor="middle" font-size="16" fill="#b42318" opacity="0.6">EXEMPLO PARA DEMONSTRAÇÃO · SEM VALOR LEGAL</text></svg>`;

/** Selfie e documento de exemplo usados pelo "Modo demo" do próprio cadastro */
export const DEMO_SELFIE = img('selfie-exemplo.svg', selfieSvg('#e0b18f', '#3b2a20', '#2f3a46'));
/** Documento de exemplo COERENTE com os dados digitados (e a "leitura" dele, para a validação cruzada) */
export const demoDocument = (name: string, cpf: string, kind: 'rg' | 'cnh', birthISO = '1990-03-12') => {
  const n = name || 'Prestador Exemplo';
  const c = cpf || '000.000.000-00';
  const birthBR = birthISO.split('-').reverse().join('/');
  return {
    front: img(`${kind}-frente-exemplo.svg`, docSvg({ kind, side: 'frente', name: n, cpf: c, birth: birthBR, skin: '#e0b18f', hair: '#3b2a20' })),
    back: img(`${kind}-verso-exemplo.svg`, docSvg({ kind, side: 'verso', name: n, cpf: c, birth: '', skin: '', hair: '' })),
    ocr: { fullName: n, cpf: c, birthDate: birthISO },
  };
};

/** Recorte do rosto nas imagens de documento geradas aqui (x, y, largura, altura — em fração da imagem) */
export const DOC_FACE_REGION = { x: 40 / 856, y: 110 / 540, w: 200 / 856, h: 250 / 540 };
export const demoCertificate = (type: string, name: string, untilBR: string) => img('certificado-exemplo.svg', certSvg(type, name || 'Prestador Exemplo', untilBR));
export const demoWork = (label: string, hue: number, kind: 'painel' | 'parede' | 'cano') => img(`${label}.svg`, workSvg(label, hue, kind));
export const demoPaper = (title: string, lines: string[]) => img(`${title}.svg`, paperSvg(title, lines));

// ---------------------------------- datas -----------------------------------
const at = (days: number, hh: number, mm = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
};
const isoDay = (days: number) => at(days, 12).slice(0, 10);
const brDay = (days: number) => {
  const d = new Date(at(days, 12));
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

// ------------------------------- cadastros ----------------------------------
type Seed = {
  id: string; vid: string; name: string; email: string; phone: string; cpf: string; birth: string; birthBR: string;
  skin: string; hair: string; kind: 'mei' | 'empresa'; cnpj: string; company: string;
  specialty: 'eletrica' | 'pintura' | 'hidraulica'; category: string; years: number; submitted: string;
  /** data impressa no documento, se for DIFERENTE da informada (divergência de propósito) */
  docBirth?: string;
  docKind: 'rg' | 'cnh'; blurred: boolean; similarity: number; certs: Array<{ type: string; untilDays?: number }>;
  works: Array<[string, number, 'painel' | 'parede' | 'cano']>;
};

const SEEDS: Seed[] = [
  {
    id: 'user-provider-p1', vid: 'ver-001', name: 'Juliana Prado', email: 'juliana.prado@demo.indispensefix.com.br', phone: '(14) 99731-4410',
    cpf: cpfFrom('529982247'), birth: '1991-05-14', birthBR: '14/05/1991', skin: '#d9a27e', hair: '#2a1d16',
    kind: 'mei', cnpj: cnpjFrom('451204870001'), company: '', specialty: 'eletrica', category: 'Elétrica Predial & QGBT', years: 9,
    submitted: at(0, 8, 40), docKind: 'cnh', blurred: false, similarity: 98,
    certs: [{ type: 'NR-10 (Segurança em eletricidade)', untilDays: 420 }, { type: 'NR-35 (Trabalho em altura)', untilDays: 300 }],
    works: [['Quadro de distribuição refeito', 210, 'painel'], ['Iluminação de garagem em LED', 40, 'painel'], ['Painel de bombas revisado', 200, 'painel']],
  },
  {
    id: 'user-provider-p2', vid: 'ver-002', name: 'Marcos Teixeira', email: 'marcos.teixeira@demo.indispensefix.com.br', phone: '(14) 99642-1187',
    cpf: cpfFrom('390533447'), birth: '1984-11-02', birthBR: '02/11/1984', skin: '#c58c63', hair: '#1c1c1c',
    kind: 'empresa', cnpj: cnpjFrom('112223330001'), company: 'Teixeira Pinturas e Reparos Ltda (demo)', specialty: 'pintura',
    category: 'Restauração de Fachadas & Impermeabilização', years: 14, submitted: at(-1, 16, 5), docKind: 'rg', blurred: false, similarity: 96,
    docBirth: '1983-11-02', // no documento: 02/11/1983 · informado: 02/11/1984 → "Data de nascimento diverge do documento"
    certs: [{ type: 'NR-35 (Trabalho em altura)', untilDays: -40 }],
    works: [['Pintura de fachada', 25, 'parede'], ['Hall de entrada', 30, 'parede']],
  },
  {
    id: 'user-provider-p3', vid: 'ver-003', name: 'Paulo Henrique Lima', email: 'paulo.lima@demo.indispensefix.com.br', phone: '(14) 99518-0923',
    cpf: cpfFrom('714602318'), birth: '1979-02-21', birthBR: '21/02/1979', skin: '#8d5a3b', hair: '#111111',
    kind: 'mei', cnpj: '', company: '', specialty: 'hidraulica', category: 'Hidráulica, Barriletes & Bombas de Recalque', years: 6,
    submitted: at(-2, 11, 20), docKind: 'rg', blurred: true, similarity: 61,
    certs: [{ type: 'Curso técnico (hidráulica predial)' }],
    works: [['Troca de prumada', 200, 'cano']],
  },
];

export const SEED_PENDING_PROVIDERS: ProviderUser[] = SEEDS.map(s => ({
  id: s.id,
  name: s.name,
  email: s.email,
  role: 'provider',
  phone: s.phone,
  document: s.kind === 'empresa' ? s.cnpj : s.cpf,
  createdAt: s.submitted,
  companyName: s.company || s.name,
  tradeName: s.company ? s.company.replace(/ Ltda.*$/, '') : `${s.name} · ${s.specialty === 'eletrica' ? 'Elétrica' : s.specialty === 'pintura' ? 'Pintura' : 'Hidráulica'}`,
  categories: [s.category],
  city: 'Marília',
  state: 'SP',
  rating: 0,
  reviewCount: 0,
  completedJobsCount: 0,
  verifiedBadges: { creaOrCft: false, technicalInsurance: false, cnpjActive: false, backgroundChecked: false },
  bio: '',
  emergencyAvailable: false,
  verificationStatus: 'pendente',
  verificationId: s.vid,
}));

export const SEED_VERIFICATIONS: ProviderVerification[] = SEEDS.map(s => ({
  id: s.vid,
  providerId: s.id,
  status: 'pendente',
  submittedAt: s.submitted,
  updatedAt: s.submitted,
  checklist: { identity: false, documents: false, certificates: false, background: false },
  audit: [{ at: s.submitted, by: s.name, action: 'enviado' }],
  application: {
    personal: { fullName: s.name, cpf: s.cpf, birthDate: s.birth, phone: s.phone, phoneVerified: true, email: s.email },
    business: {
      kind: s.kind, cnpj: s.cnpj, companyName: s.company, specialties: [s.specialty],
      cities: 'Marília, Garça, Pompeia', radiusKm: 30, yearsExperience: s.years,
    },
    document: {
      type: s.docKind,
      front: img(`${s.docKind}-frente.svg`, docSvg({ kind: s.docKind, side: 'frente', name: s.name, cpf: s.cpf, birth: (s.docBirth ?? s.birth).split('-').reverse().join('/'), skin: s.skin, hair: s.hair, blurred: s.blurred })),
      back: img(`${s.docKind}-verso.svg`, docSvg({ kind: s.docKind, side: 'verso', name: s.name, cpf: s.cpf, birth: s.birthBR, skin: s.skin, hair: s.hair, blurred: s.blurred })),
      legibility: s.blurred ? 'borrado' : 'ok',
      // documento ilegível não tem leitura automática; os demais têm (com a divergência do Marcos)
      ocr: s.blurred ? undefined : { fullName: s.name, cpf: s.cpf, birthDate: s.docBirth ?? s.birth },
    },
    biometrics: {
      consent: true,
      selfie: img('selfie.svg', selfieSvg(s.skin, s.hair, '#34414f')),
      similarity: s.similarity,
      liveness: 'aprovada',
      method: 'camera',
    },
    experience: {
      certificates: s.certs.map((c, i) => ({
        id: `${s.vid}-c${i}`,
        type: c.type,
        expiresAt: c.untilDays !== undefined ? isoDay(c.untilDays) : undefined,
        file: img(`certificado-${i + 1}.svg`, certSvg(c.type, s.name, c.untilDays !== undefined ? brDay(c.untilDays) : 'indeterminado')),
      })),
      portfolio: s.works.map(([label, hue, kind]) => img(`${label}.svg`, workSvg(label, hue, kind))),
      references: [
        { name: 'Síndica Renata Alves (Cond. Jardim Europa)', phone: '(14) 99876-1020' },
        { name: 'Carlos Mendes (Mirante dos Pinheiros)', phone: '(14) 99812-1100' },
      ].slice(0, s.id === 'user-provider-p3' ? 1 : 2),
    },
    compliance: {
      addressProof: img('comprovante-endereco.svg', paperSvg('Comprovante de endereço', [s.name, 'Rua das Acácias, 120 — Marília/SP', 'Conta de energia · referência do mês'])),
      criminalRecord: img('antecedentes.svg', paperSvg('Certidão de antecedentes', [s.name, `CPF ${s.cpf}`, 'NADA CONSTA (exemplo)'])),
      payout: { kind: 'pix', pixKey: s.email, bank: '', agency: '', account: '' },
    },
    termsAccepted: true,
  },
}));

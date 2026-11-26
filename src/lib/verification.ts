// Cadastro e verificação do prestador: catálogo, máscaras, validações e ferramentas de imagem.
// Tudo local (sem serviços externos).
import type { ProviderApplication, ProviderVerification, Specialty, VerificationFile, VerificationStatus } from '../types';

// ------------------------------- catálogo ----------------------------------
export const SPECIALTIES: Array<{ id: Specialty; label: string; category: string }> = [
  { id: 'eletrica', label: 'Elétrica', category: 'Elétrica Predial & QGBT' },
  { id: 'hidraulica', label: 'Hidráulica', category: 'Hidráulica, Barriletes & Bombas de Recalque' },
  { id: 'ar', label: 'Ar-condicionado', category: 'Climatização & PMOC' },
  { id: 'portoes', label: 'Portões/Interfone', category: 'Portaria Remota, CFTV & Interfonia' },
  { id: 'pintura', label: 'Pintura/Reparos', category: 'Restauração de Fachadas & Impermeabilização' },
  { id: 'seguranca', label: 'Segurança/AVCB', category: 'Prevenção de Incêndio (AVCB & SPDA)' },
  { id: 'elevadores', label: 'Elevadores', category: 'Manutenção e Auditoria de Elevadores' },
];
export const specialtyLabel = (s: Specialty) => SPECIALTIES.find(x => x.id === s)?.label ?? s;
export const specialtyCategory = (s: Specialty) => SPECIALTIES.find(x => x.id === s)?.category ?? 'Elétrica Predial & QGBT';

/** Certificados por especialidade: `required` bloqueia o envio; `expires` pede validade */
export const CERTIFICATE_CATALOG: Array<{ type: string; specialties: Specialty[]; required: boolean; expires: boolean; hint: string }> = [
  { type: 'NR-10 (Segurança em eletricidade)', specialties: ['eletrica'], required: true, expires: true, hint: 'Obrigatório para elétrica · reciclagem a cada 2 anos' },
  { type: 'NR-35 (Trabalho em altura)', specialties: ['pintura', 'elevadores', 'ar'], required: false, expires: true, hint: 'Exigido para serviços acima de 2 m (fachadas, telhados, condensadoras)' },
  { type: 'Registro CREA/CFT', specialties: ['seguranca', 'elevadores'], required: true, expires: false, hint: 'Obrigatório para laudos, AVCB e elevadores' },
  { type: 'Curso de refrigeração / PMOC', specialties: ['ar'], required: false, expires: false, hint: 'Recomendado para climatização' },
  { type: 'Curso técnico (hidráulica predial)', specialties: ['hidraulica'], required: false, expires: false, hint: 'Recomendado' },
  { type: 'Curso de automação de portões / CFTV', specialties: ['portoes'], required: false, expires: false, hint: 'Recomendado' },
];
export const certificatesFor = (specialties: Specialty[]) =>
  CERTIFICATE_CATALOG.filter(c => c.specialties.some(s => specialties.includes(s)));

export const ADJUSTABLE_ITEMS = [
  'Documento (frente e verso)',
  'Selfie / biometria',
  'Certificados',
  'Portfólio',
  'Comprovante de endereço',
  'Certidão de antecedentes',
  'Dados para recebimento',
] as const;

export const STATUS_META: Record<VerificationStatus, { label: string; cls: string; dot: string }> = {
  pendente: { label: 'Pendente', cls: 'bg-amber-50 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  em_analise: { label: 'Em análise', cls: 'bg-sky-50 text-sky-800 border-sky-200', dot: 'bg-sky-500' },
  aprovado: { label: 'Aprovado', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
  reprovado: { label: 'Reprovado', cls: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' },
  ajuste: { label: 'Pendência de documento', cls: 'bg-purple-50 text-purple-800 border-purple-200', dot: 'bg-purple-500' },
};

// --------------------------------- máscaras ---------------------------------
const digits = (v: string) => v.replace(/\D/g, '');
export const maskCPF = (v: string) => {
  const d = digits(v).slice(0, 11);
  return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
};
export const maskCNPJ = (v: string) => {
  const d = digits(v).slice(0, 14);
  return d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
};
export const maskPhone = (v: string) => {
  const d = digits(v).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

// -------------------------------- validações --------------------------------
export const isValidCPF = (v: string) => {
  const d = digits(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
};

export const isValidCNPJ = (v: string) => {
  const d = digits(v);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (len: number) => {
    const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = w.reduce((s, wi, i) => s + Number(d[i]) * wi, 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
};

export const ageFrom = (birthISO: string, now = new Date()) => {
  const b = new Date(`${birthISO}T00:00:00`);
  if (Number.isNaN(b.getTime())) return -1;
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
};

export const isValidPhone = (v: string) => /^\d{2}9\d{8}$/.test(digits(v));
export const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const isExpired = (iso?: string) => !!iso && iso < todayISO();

/** Código do SMS no modo demo */
export const DEMO_SMS_CODE = '482915';

export const STEPS = [
  'Dados pessoais',
  'Atuação',
  'Documento com foto',
  'Biometria facial',
  'Experiência',
  'Endereço e recebimento',
  'Revisão e envio',
] as const;

export type StepErrors = Record<string, string>;

/** Validação de cada etapa (mensagens claras, em português) */
export const validateStep = (step: number, a: ProviderApplication, pw: { password: string; confirm: string; required: boolean }): StepErrors => {
  const e: StepErrors = {};
  if (step === 0) {
    const p = a.personal;
    if (p.fullName.trim().split(/\s+/).length < 2) e.fullName = 'Informe nome e sobrenome.';
    if (!isValidCPF(p.cpf)) e.cpf = 'CPF inválido. Confira os 11 números.';
    const age = ageFrom(p.birthDate);
    if (!p.birthDate) e.birthDate = 'Informe a data de nascimento.';
    else if (age < 18) e.birthDate = 'É preciso ter 18 anos ou mais para se cadastrar.';
    else if (age > 100) e.birthDate = 'Confira a data de nascimento.';
    if (!isValidPhone(p.phone)) e.phone = 'Celular inválido. Use DDD + 9 dígitos.';
    else if (!p.phoneVerified) e.phone = 'Confirme o celular com o código enviado por SMS.';
    if (!isValidEmail(p.email)) e.email = 'E-mail inválido.';
    if (pw.required) {
      if (pw.password.length < 8 || !/\d/.test(pw.password) || !/[a-zA-Z]/.test(pw.password)) e.password = 'A senha precisa de 8+ caracteres, com letras e números.';
      if (pw.confirm !== pw.password) e.confirm = 'As senhas não são iguais.';
    }
  }
  if (step === 1) {
    const b = a.business;
    if (b.kind === 'empresa') {
      if (!isValidCNPJ(b.cnpj)) e.cnpj = 'CNPJ inválido. Confira os 14 números.';
      if (b.companyName.trim().length < 3) e.companyName = 'Informe a razão social.';
    } else if (b.cnpj && !isValidCNPJ(b.cnpj)) {
      e.cnpj = 'CNPJ do MEI inválido (deixe em branco se ainda não tiver).';
    }
    if (b.specialties.length === 0) e.specialties = 'Escolha pelo menos uma especialidade.';
    if (b.cities.trim().length < 3) e.cities = 'Informe a(s) cidade(s) onde você atende.';
    if (!(b.yearsExperience >= 0 && b.yearsExperience <= 60)) e.yearsExperience = 'Informe os anos de experiência (0 a 60).';
  }
  if (step === 2) {
    const d = a.document;
    if (!d.front) e.front = 'Envie a foto da frente do documento.';
    if (!d.back) e.back = 'Envie a foto do verso do documento.';
    if (d.front && d.back && d.legibility === 'borrado') e.legibility = 'Uma das fotos ficou borrada. Tire de novo, com boa luz e sem reflexo.';
  }
  if (step === 3) {
    const bio = a.biometrics;
    if (!bio.consent) e.consent = 'Para continuar, autorize o uso da imagem para verificação.';
    else if (!bio.selfie || !bio.similarity) e.selfie = 'Faça a verificação facial (ou envie uma selfie).';
  }
  if (step === 4) {
    const x = a.experience;
    for (const req of certificatesFor(a.business.specialties).filter(c => c.required)) {
      const c = x.certificates.find(k => k.type === req.type);
      if (!c?.file) { e.certificates = `Envie o certificado obrigatório: ${req.type}.`; break; }
      if (req.expires && !c.expiresAt) { e.certificates = `Informe a validade de ${req.type}.`; break; }
      if (isExpired(c.expiresAt)) { e.certificates = `${req.type} está vencido. Envie o certificado atualizado.`; break; }
    }
    if (x.portfolio.length === 0) e.portfolio = 'Envie ao menos 1 foto de trabalho anterior.';
    const refs = x.references.filter(r => r.name.trim() || r.phone.trim());
    if (refs.length === 0) e.references = 'Informe ao menos 1 referência (síndico ou cliente anterior).';
    else if (refs.some(r => r.name.trim().length < 3 || !/^\d{10,11}$/.test(digits(r.phone)))) e.references = 'Confira nome e telefone das referências.';
  }
  if (step === 5) {
    const c = a.compliance;
    if (!c.addressProof) e.addressProof = 'Envie o comprovante de endereço.';
    if (!c.criminalRecord) e.criminalRecord = 'Envie a certidão de antecedentes criminais.';
    if (c.payout.kind === 'pix' && c.payout.pixKey.trim().length < 5) e.payout = 'Informe a chave Pix para receber.';
    if (c.payout.kind === 'banco' && (!c.payout.bank.trim() || !/^\d{3,5}$/.test(c.payout.agency) || !/^[\dXx-]{4,14}$/.test(c.payout.account)))
      e.payout = 'Informe banco, agência (só números) e conta.';
  }
  if (step === 6 && !a.termsAccepted) e.terms = 'Aceite os Termos do Prestador para enviar.';
  return e;
};

/** Validação cruzada: dados informados × dados lidos do documento */
export type CrossCheckItem = { key: 'fullName' | 'cpf' | 'birthDate'; label: string; informed: string; document: string; ok: boolean };
const normName = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const brFromISO = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '—');
export const crossCheck = (a: ProviderApplication): CrossCheckItem[] | null => {
  const o = a.document.ocr;
  if (!o) return null;
  const p = a.personal;
  return [
    { key: 'fullName', label: 'Nome', informed: p.fullName, document: o.fullName, ok: normName(p.fullName) === normName(o.fullName) },
    { key: 'cpf', label: 'CPF', informed: p.cpf, document: o.cpf, ok: digits(p.cpf) === digits(o.cpf) },
    { key: 'birthDate', label: 'Data de nascimento', informed: brFromISO(p.birthDate), document: brFromISO(o.birthDate), ok: p.birthDate === o.birthDate },
  ];
};
export const crossCheckDivergences = (a: ProviderApplication) => (crossCheck(a) ?? []).filter(c => !c.ok);

/** Alertas automáticos para o analista */
export const verificationFlags = (v: ProviderVerification): string[] => {
  const a = v.application;
  const f: string[] = [];
  crossCheckDivergences(a).forEach(c => f.push(`${c.label} diverge do documento`));
  if (a.document.legibility === 'borrado') f.push('Documento ilegível');
  if (a.experience.certificates.some(c => isExpired(c.expiresAt))) f.push('Certificado vencido');
  if ((a.biometrics.similarity ?? 0) > 0 && (a.biometrics.similarity ?? 0) < 85) f.push('Baixa similaridade facial');
  if (!isValidCPF(a.personal.cpf)) f.push('CPF inválido');
  if (a.business.kind === 'empresa' && !isValidCNPJ(a.business.cnpj)) f.push('CNPJ inválido');
  return f;
};

export const emptyApplication = (): ProviderApplication => ({
  personal: { fullName: '', cpf: '', birthDate: '', phone: '', phoneVerified: false, email: '' },
  business: { kind: 'mei', cnpj: '', companyName: '', specialties: [], cities: 'Marília', radiusKm: 20, yearsExperience: 0 },
  document: { type: 'cnh', legibility: 'pendente' },
  biometrics: { consent: false, liveness: 'nao_realizada' },
  experience: { certificates: [], portfolio: [], references: [{ name: '', phone: '' }] },
  compliance: { payout: { kind: 'pix', pixKey: '', bank: '', agency: '', account: '' } },
  termsAccepted: false,
});

// --------------------------------- imagens ----------------------------------
const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });

const readAsDataURL = (file: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });

/** Comprime a foto (máx. 1000 px, JPEG) para caber no armazenamento do navegador. PDF guarda só o nome. */
export const fileToVerificationFile = async (file: File, maxSide = 1000): Promise<VerificationFile> => {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return { name: file.name, kind: 'pdf' };
  const img = await loadImage(await readAsDataURL(file));
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return { name: file.name, kind: 'image', dataUrl: c.toDataURL('image/jpeg', 0.72) };
};

/**
 * Checagem de legibilidade "de verdade", simples: mede a energia de bordas (nitidez) da imagem
 * reduzida em tons de cinza. Foto tremida/desfocada tem pouca variação entre pixels vizinhos.
 */
export const sharpnessScore = async (dataUrl: string): Promise<number> => {
  const img = await loadImage(dataUrl);
  const W = 320;
  const H = Math.max(1, Math.round((img.height / img.width) * W));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, W, H);
  const { data } = ctx.getImageData(0, 0, W, H);
  const g = (x: number, y: number) => {
    const i = (y * W + x) * 4;
    return data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
  };
  let sum = 0, n = 0;
  for (let y = 1; y < H - 1; y += 2) {
    for (let x = 1; x < W - 1; x += 2) {
      const lap = 4 * g(x, y) - g(x - 1, y) - g(x + 1, y) - g(x, y - 1) - g(x, y + 1);
      sum += lap * lap;
      n++;
    }
  }
  return n ? sum / n : 0;
};
/** abaixo disso a foto é considerada borrada */
export const SHARPNESS_MIN = 18;

/** Captura o quadro atual do vídeo da câmera como JPEG */
export const captureFrame = (video: HTMLVideoElement, maxSide = 640): string => {
  const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(video.videoWidth * scale);
  c.height = Math.round(video.videoHeight * scale);
  const ctx = c.getContext('2d')!;
  // selfie espelhada, como o usuário se vê
  ctx.translate(c.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
};

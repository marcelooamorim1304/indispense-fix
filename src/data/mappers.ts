// ---------------------------------------------------------------------------
// Conversão entre os objetos das telas (types/index.ts) e as linhas do banco
// (schema public do Supabase). Usado pelo app (src/data/supabaseRepo.ts) e
// pelo seed (scripts/seed.ts) — os dois gravam exatamente o mesmo formato.
// ---------------------------------------------------------------------------
import type {
  AdminUser, AppUser, ChatMessage, ContractJob, ContractorUser, EscrowEvent, EscrowPayment, EscrowStatus,
  JobDispute, JobStatus, NotificationItem, ProviderApplication, ProviderUser, ProviderVerification, Review,
  ServiceCategory, VerificationFile, VerificationStatus,
} from '../types';
import { COMPLETE_MARKET_SERVICES } from './catalog';
import {
  appIdFrom, condoIdOf, disputeIdOf, laudoIdOf, paymentIdOf, reviewIdOf, serviceIdOf, uuidFrom, verificationIdOf,
} from './ids';
import { splitAmount, APPROVAL_WINDOW_MS } from '../lib/escrow';
import { verificationFlags } from '../lib/verification';

// ------------------------------- tipos do banco --------------------------------
export type DbStatusPedido = 'aguardando_pagamento' | 'recebido' | 'tecnico_a_caminho' | 'em_execucao' | 'aguardando_aprovacao' | 'em_contestacao' | 'concluido' | 'cancelado';
export type DbStatusPagamento = 'aguardando_pagamento' | 'em_custodia' | 'liberado' | 'em_contestacao' | 'reembolsado_parcial' | 'reembolsado_total';
export type DbStatusVerificacao = 'pendente' | 'em_analise' | 'pendencia_documento' | 'aprovado' | 'reprovado';
export type DbPerfil = 'sindico' | 'prestador' | 'admin';

export interface PerfilRow { id: string; perfil: DbPerfil; nome: string; email: string; celular: string | null; criado_em?: string }
export interface CondominioRow { id: string; nome: string; cnpj: string | null; tipo: string | null; endereco: string; cidade: string; uf: string; sindico_id: string | null; criado_em?: string }
export interface PrestadorRow {
  id: string; nome_exibicao: string; tipo: string; cpf: string | null; cnpj: string | null; data_nascimento: string | null;
  especialidades: string[]; cidades: string[]; raio_km: number; anos_experiencia: number; chave_pix: string | null;
  status_verificacao: DbStatusVerificacao; avaliacao_media: number; total_avaliacoes: number; criado_em?: string;
}
export interface ServicoRow { id: string; categoria: string; titulo: string; descricao: string | null; o_que_inclui: string | null; preco_base: number; garantia: string | null; ativo: boolean }
export interface PedidoRow {
  id: string; codigo: string; condominio_id: string; sindico_id: string; prestador_id: string | null; servico_id: string | null;
  titulo: string; descricao: string; local_exato: string | null; agendado_para: string; periodo: string | null; valor: number;
  status: DbStatusPedido; criado_em: string; atualizado_em: string;
}
export interface PagamentoRow {
  id: string; pedido_id: string; forma: string; valor_total: number; taxa_percentual?: number; valor_taxa?: number | null; valor_prestador?: number | null;
  valor_reembolsado: number; status: DbStatusPagamento; transacao_id: string | null; pago_em: string | null;
  liberacao_auto_em: string | null; liberado_em: string | null;
}
export interface EventoPagamentoRow { id?: number; pagamento_id: string; tipo: string; descricao: string | null; valor: number | null; criado_em: string }
export interface ContestacaoRow {
  id: string; pedido_id: string; aberta_por: string; motivo: string; descricao: string; fotos: string[];
  aberta_em: string; prazo_decisao: string; decisao: 'liberar_tecnico' | 'reembolso_parcial' | 'reembolso_total' | null;
  valor_reembolso: number | null; justificativa: string | null; decidido_por: string | null; decidido_em: string | null;
}
export interface LaudoRow { id: string; pedido_id: string; prestador_id: string; descricao: string; arquivos: string[]; enviado_em: string }
export interface AvaliacaoRow { id: string; pedido_id: string; prestador_id: string; nota: number; comentario: string | null; criado_em: string }
export interface MensagemRow { id?: number; pedido_id: string; autor_id: string; texto: string; criado_em: string }
export interface NotificacaoRow { id?: number; usuario_id: string; titulo: string; mensagem: string | null; lida: boolean; criado_em: string }
export interface VerificacaoRow {
  id: string; prestador_id: string; status: DbStatusVerificacao; documento_tipo: string | null; documento_frente: string | null;
  documento_verso: string | null; selfie: string | null; similaridade_facial: number | null; prova_de_vida_ok: boolean | null;
  consentimento_lgpd: boolean; comprovante_endereco: string | null; antecedentes: string | null; alertas: string[];
  checklist: VerificacaoChecklist; enviado_em: string; analisado_por: string | null; analisado_em: string | null; motivo_decisao: string | null;
}
export interface CertificadoRow { id: string; prestador_id: string; nome: string; arquivo: string | null; valido_ate: string | null }
export interface ReferenciaRow { id: string; prestador_id: string; nome: string; telefone: string | null }
export interface AuditoriaRow { id?: number; usuario_id: string | null; acao: string; entidade: string; entidade_id: string | null; detalhes: Record<string, unknown> | null; criado_em?: string }

/** Arquivo como fica guardado no banco: só o caminho no Storage */
export interface StoredFile { name: string; kind: 'image' | 'pdf'; bucket?: string; path?: string }

/**
 * checklist (jsonb) da verificação: os 4 itens do analista + o formulário enviado
 * (sem os arquivos — eles vão para o Storage) + a trilha de análise do cadastro.
 */
export interface VerificacaoChecklist {
  identity: boolean; documents: boolean; certificates: boolean; background: boolean;
  formulario?: StoredApplication;
  trilha?: ProviderVerification['audit'];
  decisao?: ProviderVerification['decision'];
  status_app?: VerificationStatus;
  id_app?: string;
}

type FileSlots<T> = { [K in keyof T]: T[K] extends VerificationFile | undefined ? StoredFile | undefined : T[K] };
export type StoredApplication = Omit<ProviderApplication, 'document' | 'biometrics' | 'experience' | 'compliance'> & {
  document: FileSlots<ProviderApplication['document']>;
  biometrics: FileSlots<ProviderApplication['biometrics']>;
  experience: Omit<ProviderApplication['experience'], 'certificates' | 'portfolio'> & {
    certificates: Array<Omit<ProviderApplication['experience']['certificates'][number], 'file'> & { file?: StoredFile }>;
    portfolio: StoredFile[];
  };
  compliance: Omit<ProviderApplication['compliance'], 'addressProof' | 'criminalRecord'> & { addressProof?: StoredFile; criminalRecord?: StoredFile };
};

// ---------------------------------- helpers -----------------------------------
const ADMIN_APP_ID = 'user-admin-master';
export const CENTRAL_ID = 'indispense-central';
const ms = (iso?: string | null) => (iso ? new Date(iso).getTime() : 0);
export const sameInstant = (a?: string | null, b?: string | null) => ms(a) === ms(b);
const iso = (v?: string | null) => (v ? new Date(v).toISOString() : undefined);
const onlyDigits = (s?: string) => (s ?? '').replace(/\D/g, '');
const cleanName = (s: string) => s.replace(/\s*\(.*\)$/, '').trim();
/** caminho no Storage: "<uuid>/<pasta>/<arquivo>" */
export const isStorageRef = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/.+/i.test(s);
/** nome para mostrar na tela (caminho do Storage → só o arquivo) */
export const displayFileName = (s: string) => (isStorageRef(s) ? s.split('/').pop() ?? s : s);

const MARKET_IDS = new Set(COMPLETE_MARKET_SERVICES.map(s => s.id));
/** Serviço do catálogo do banco (só os da vitrine existem lá) */
export const servicoIdOf = (serviceId?: string) => (serviceId && MARKET_IDS.has(serviceId) ? serviceIdOf(serviceId) : null);

/** Data local AAAA-MM-DD + hora → ISO (agendado_para) */
const scheduleToIso = (date: string, time: string, fallback: string) => {
  if (!date) return iso(fallback) ?? new Date().toISOString();
  const hhmm = /^\d{1,2}:\d{2}$/.test(time) ? time : '09:00';
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh, mm, 0, 0).toISOString();
};
const isoToLocalDate = (value: string) => {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ------------------------------- status: pedido --------------------------------
export const toDbStatusPedido = (job: ContractJob): DbStatusPedido => {
  if (job.dispute && !job.dispute.resolution && job.escrowPayment.status === 'em_contestacao') return 'em_contestacao';
  switch (job.status) {
    case 'cancelado': return 'cancelado';
    case 'concluido': return 'concluido';
    case 'aguardando_vistoria': return 'aguardando_aprovacao';
    case 'em_execucao': return 'em_execucao';
    case 'tecnico_a_caminho': return 'tecnico_a_caminho';
    case 'agendado': return 'recebido';
    default: return job.escrowPayment.status === 'pendente_pagamento' ? 'aguardando_pagamento' : 'recebido';
  }
};

/** Ordem do serviço: quanto maior, mais adiante no fluxo */
const JOB_RANK: Record<JobStatus, number> = {
  triagem_indispense: 0, solicitado: 0, em_negociacao: 1, agendado: 2, tecnico_a_caminho: 3,
  em_execucao: 4, aguardando_vistoria: 5, concluido: 6, cancelado: 6,
};

/**
 * Status do banco → status das telas. Se a cópia deste navegador está MAIS ADIANTE
 * (ex.: o RLS não deixou gravar a última mudança), ela vale — a tela nunca volta no tempo.
 */
export const fromDbStatusPedido = (s: DbStatusPedido, local?: ContractJob): JobStatus => {
  const remote = fromDbStatusPedidoRaw(s, local);
  if (local && JOB_RANK[local.status] > JOB_RANK[remote]) return local.status;
  return remote;
};

const fromDbStatusPedidoRaw = (s: DbStatusPedido, local?: ContractJob): JobStatus => {
  if (local && toDbStatusPedido(local) === s) return local.status;
  switch (s) {
    case 'aguardando_pagamento': return 'solicitado';
    case 'recebido': return 'agendado';
    case 'tecnico_a_caminho': return 'tecnico_a_caminho';
    case 'em_execucao': return 'em_execucao';
    case 'aguardando_aprovacao': return 'aguardando_vistoria';
    case 'em_contestacao': return 'aguardando_vistoria';
    case 'concluido': return 'concluido';
    case 'cancelado': return 'cancelado';
  }
};

// ----------------------------- status: pagamento -------------------------------
const ESCROW_TO_DB: Record<EscrowStatus, DbStatusPagamento> = {
  pendente_pagamento: 'aguardando_pagamento',
  retido_escrow: 'em_custodia',
  liberado_ao_prestador: 'liberado',
  em_contestacao: 'em_contestacao',
  reembolsado_parcial: 'reembolsado_parcial',
  estornado: 'reembolsado_total',
};
const DB_TO_ESCROW: Record<DbStatusPagamento, EscrowStatus> = {
  aguardando_pagamento: 'pendente_pagamento',
  em_custodia: 'retido_escrow',
  liberado: 'liberado_ao_prestador',
  em_contestacao: 'em_contestacao',
  reembolsado_parcial: 'reembolsado_parcial',
  reembolsado_total: 'estornado',
};
export const toDbStatusPagamento = (s: EscrowStatus) => ESCROW_TO_DB[s];

/** Ordem do dinheiro: quanto maior, mais adiante no fluxo */
const ESCROW_RANK: Record<EscrowStatus, number> = {
  pendente_pagamento: 0, retido_escrow: 1, em_contestacao: 2, liberado_ao_prestador: 3, reembolsado_parcial: 3, estornado: 3,
};
/** O que o status do pedido garante sobre o dinheiro (pedido "recebido" em diante já foi pago) */
const escrowImpliedBy = (s: DbStatusPedido): EscrowStatus => {
  switch (s) {
    case 'recebido': case 'tecnico_a_caminho': case 'em_execucao': case 'aguardando_aprovacao': return 'retido_escrow';
    case 'em_contestacao': return 'em_contestacao';
    case 'concluido': return 'liberado_ao_prestador';
    default: return 'pendente_pagamento';
  }
};
export const fromDbStatusPagamento = (s: DbStatusPagamento) => DB_TO_ESCROW[s] ?? 'pendente_pagamento';

// ---------------------------- status: verificação ------------------------------
export const toDbStatusVerificacao = (s: VerificationStatus): DbStatusVerificacao => (s === 'ajuste' ? 'pendencia_documento' : s);
export const fromDbStatusVerificacao = (s: DbStatusVerificacao): VerificationStatus => (s === 'pendencia_documento' ? 'ajuste' : s);

// ================================ app → banco ==================================
export const perfilRow = (u: AppUser): PerfilRow => ({
  id: uuidFrom(u.id),
  perfil: u.role === 'admin' ? 'admin' : u.role === 'provider' ? 'prestador' : 'sindico',
  nome: u.name,
  email: u.email.toLowerCase(),
  celular: u.phone || null,
  criado_em: iso(u.createdAt),
});

export const condominioRow = (c: ContractorUser): CondominioRow => ({
  id: condoIdOf(c.id),
  nome: c.condoName,
  cnpj: null,
  tipo: c.corporateUnits?.find(u => u.id === c.activeUnitId)?.type ?? 'condo_residencial',
  endereco: c.condoAddress,
  cidade: /Marília/i.test(c.condoAddress) ? 'Marília' : (c.condoAddress.split(' - ').slice(-2, -1)[0]?.split(',').pop()?.trim() || 'Marília'),
  uf: 'SP',
  sindico_id: uuidFrom(c.id),
  criado_em: iso(c.createdAt),
});

/**
 * prestadores.tipo tem um CHECK (prestadores_tipo_check) que, nos testes, só aceitou 'empresa'.
 * O tipo real (MEI/autônomo ou empresa) fica no formulário da verificação (checklist.formulario).
 * Quando souber o valor aceito para MEI, troque aqui.
 */
export const TIPO_PRESTADOR_MEI = 'empresa';

export const prestadorRow = (p: ProviderUser, app?: ProviderApplication): PrestadorRow => ({
  id: uuidFrom(p.id),
  nome_exibicao: p.tradeName || p.companyName || p.name,
  tipo: app?.business.kind === 'mei' ? TIPO_PRESTADOR_MEI : 'empresa',
  cpf: app?.personal.cpf || (onlyDigits(p.document).length === 11 ? p.document : null),
  cnpj: app?.business.cnpj || (onlyDigits(p.document).length === 14 ? p.document : null),
  data_nascimento: app?.personal.birthDate || null,
  especialidades: p.categories,
  cidades: app ? app.business.cities.split(',').map(s => s.trim()).filter(Boolean) : [p.city],
  raio_km: app?.business.radiusKm ?? 30,
  anos_experiencia: app?.business.yearsExperience ?? 10,
  chave_pix: app?.compliance.payout.pixKey || null,
  status_verificacao: toDbStatusVerificacao(p.verificationStatus ?? 'aprovado'),
  avaliacao_media: p.rating,
  total_avaliacoes: p.reviewCount,
  criado_em: iso(p.createdAt),
});

export const servicoRow = (s: (typeof COMPLETE_MARKET_SERVICES)[number]): ServicoRow => ({
  id: serviceIdOf(s.id),
  categoria: s.category,
  titulo: s.title,
  descricao: s.shortDesc,
  o_que_inclui: s.details ?? null,
  preco_base: s.basePrice,
  garantia: s.warranty,
  ativo: true,
});

export const pedidoRow = (j: ContractJob): PedidoRow => ({
  id: uuidFrom(j.id),
  codigo: j.id,
  condominio_id: condoIdOf(j.contractorId),
  sindico_id: uuidFrom(j.contractorId),
  prestador_id: j.providerId ? uuidFrom(j.providerId) : null,
  servico_id: servicoIdOf(j.serviceId),
  titulo: j.title,
  descricao: j.description,
  local_exato: j.condoAddress || null,
  agendado_para: scheduleToIso(j.scheduledDate, j.scheduledTime, j.createdAt),
  periodo: j.scheduledTime || null,
  valor: j.agreedPrice,
  status: toDbStatusPedido(j),
  criado_em: iso(j.createdAt)!,
  atualizado_em: iso(j.updatedAt)!,
});

export const pagamentoRow = (j: ContractJob): PagamentoRow => {
  const p = j.escrowPayment;
  return {
    id: paymentIdOf(j.id),
    pedido_id: uuidFrom(j.id),
    forma: p.method,
    valor_total: p.amount,
    taxa_percentual: 12,
    valor_reembolsado: p.refundedAmount ?? (p.status === 'estornado' ? p.amount : 0),
    status: toDbStatusPagamento(p.status),
    transacao_id: p.gateway?.chargeId ?? p.escrowCustodyCode ?? null,
    pago_em: iso(p.paidAt) ?? null,
    liberacao_auto_em: iso(j.approvalDeadline) ?? null,
    liberado_em: iso(p.releasedAt) ?? null,
  };
};

const eventValue = (e: EscrowEvent, p: EscrowPayment): number | null => {
  switch (e.type) {
    case 'pago': case 'custodia': return p.amount;
    case 'liberado': case 'liberado_automatico': case 'sacado': return p.releasedNet ?? p.providerNet;
    case 'reembolso_parcial': case 'reembolso_total': return p.refundedAmount ?? p.amount;
    default: return null;
  }
};
export const eventoRows = (j: ContractJob): EventoPagamentoRow[] =>
  (j.escrowPayment.events ?? []).map(e => ({
    pagamento_id: paymentIdOf(j.id),
    tipo: e.type,
    descricao: e.note ?? null,
    valor: eventValue(e, j.escrowPayment),
    criado_em: iso(e.at)!,
  }));
export const eventKey = (pagamentoId: string, tipo: string, at: string) => `${pagamentoId}|${tipo}|${ms(at)}`;

const DECISAO: Record<NonNullable<JobDispute['resolution']>, NonNullable<ContestacaoRow['decisao']>> = {
  liberar: 'liberar_tecnico', parcial: 'reembolso_parcial', total: 'reembolso_total',
};
export const contestacaoRow = (j: ContractJob, decidedByAppId?: string, photoPaths?: string[]): ContestacaoRow | null => {
  const d = j.dispute;
  if (!d) return null;
  const deadline = new Date(d.openedAt);
  let added = 0;
  while (added < 2) { deadline.setDate(deadline.getDate() + 1); if (deadline.getDay() !== 0 && deadline.getDay() !== 6) added++; }
  return {
    id: disputeIdOf(j.id),
    pedido_id: uuidFrom(j.id),
    aberta_por: uuidFrom(j.contractorId),
    motivo: d.reason,
    descricao: d.description,
    fotos: photoPaths ?? (d.photo && isStorageRef(d.photo) ? [d.photo] : []),
    aberta_em: iso(d.openedAt)!,
    prazo_decisao: deadline.toISOString(),
    decisao: d.resolution ? DECISAO[d.resolution] : null,
    valor_reembolso: d.resolution ? (d.refundAmount ?? 0) : null,
    justificativa: d.justification || null,
    decidido_por: d.resolution ? uuidFrom(decidedByAppId ?? ADMIN_APP_ID) : null,
    decidido_em: iso(d.resolvedAt) ?? null,
  };
};

export const laudoRow = (j: ContractJob, filePaths?: string[]): LaudoRow | null =>
  j.completionNotes
    ? {
        id: laudoIdOf(j.id),
        pedido_id: uuidFrom(j.id),
        prestador_id: uuidFrom(j.providerId),
        descricao: j.completionNotes,
        arquivos: filePaths ?? (j.completionProofPhotos ?? []).filter(f => !f.startsWith('data:')),
        enviado_em: iso(j.escrowPayment.events?.find(e => e.type === 'aguardando_aprovacao')?.at) ?? iso(j.updatedAt)!,
      }
    : null;

/** Só avaliações do síndico sobre o técnico existem no banco */
export const avaliacaoRow = (r: Review): AvaliacaoRow | null =>
  r.authorRole === 'contractor' && r.targetRole === 'provider'
    ? { id: reviewIdOf(r.id), pedido_id: uuidFrom(r.jobId), prestador_id: uuidFrom(r.targetId), nota: Math.round(r.rating), comentario: r.comment || null, criado_em: iso(r.createdAt)! }
    : null;

export const mensagemRow = (m: ChatMessage): MensagemRow => ({
  pedido_id: uuidFrom(m.jobId),
  autor_id: uuidFrom(m.senderId === CENTRAL_ID || m.senderRole === 'intermediary' ? ADMIN_APP_ID : m.senderId),
  texto: m.text,
  criado_em: iso(m.timestamp)!,
});

export const notificacaoRow = (n: NotificationItem): NotificacaoRow => ({
  usuario_id: uuidFrom(n.userId),
  titulo: n.title,
  mensagem: n.message || null,
  lida: n.read,
  criado_em: iso(n.createdAt)!,
});

const strip = (f?: VerificationFile, stored?: StoredFile): StoredFile | undefined =>
  f ? { name: f.name, kind: f.kind, ...(stored?.path ? { bucket: stored.bucket, path: stored.path } : {}) } : undefined;

/** Formulário sem os dados dos arquivos; `files` = caminhos já enviados ao Storage, por slot */
export const storedApplication = (a: ProviderApplication, files: Record<string, StoredFile | undefined> = {}): StoredApplication => ({
  ...a,
  document: { ...a.document, front: strip(a.document.front, files.front), back: strip(a.document.back, files.back) },
  biometrics: { ...a.biometrics, selfie: strip(a.biometrics.selfie, files.selfie) },
  experience: {
    ...a.experience,
    certificates: a.experience.certificates.map(c => ({ ...c, file: strip(c.file, files[`cert:${c.id}`]) })),
    portfolio: a.experience.portfolio.map((p, i) => strip(p, files[`portfolio:${i}`])!).filter(Boolean),
  },
  compliance: { ...a.compliance, addressProof: strip(a.compliance.addressProof, files.addressProof), criminalRecord: strip(a.compliance.criminalRecord, files.criminalRecord) },
});

export const verificacaoRow = (v: ProviderVerification, files: Record<string, StoredFile | undefined> = {}, analystAppId?: string): VerificacaoRow => {
  const a = v.application;
  const decided = v.status === 'aprovado' || v.status === 'reprovado' || v.status === 'ajuste';
  return {
    id: verificationIdOf(v.id),
    prestador_id: uuidFrom(v.providerId),
    status: toDbStatusVerificacao(v.status),
    documento_tipo: a.document.type,
    documento_frente: files.front?.path ?? null,
    documento_verso: files.back?.path ?? null,
    selfie: files.selfie?.path ?? null,
    similaridade_facial: a.biometrics.similarity ?? null,
    prova_de_vida_ok: a.biometrics.liveness === 'aprovada',
    consentimento_lgpd: a.biometrics.consent,
    comprovante_endereco: files.addressProof?.path ?? null,
    antecedentes: files.criminalRecord?.path ?? null,
    alertas: verificationFlags(v),
    checklist: {
      ...v.checklist,
      formulario: storedApplication(a, files),
      trilha: v.audit,
      decisao: v.decision,
      status_app: v.status,
      id_app: v.id,
    },
    enviado_em: iso(v.submittedAt)!,
    analisado_por: v.status !== 'pendente' && analystAppId ? uuidFrom(analystAppId) : null,
    analisado_em: decided ? iso(v.updatedAt) ?? null : null,
    motivo_decisao: v.decision?.reason ?? (v.decision?.items?.length ? `${v.decision.items.join(', ')} — ${v.decision.message ?? ''}` : v.decision?.message ?? null),
  };
};

export const certificadoRows = (v: ProviderVerification, files: Record<string, StoredFile | undefined> = {}): CertificadoRow[] =>
  v.application.experience.certificates.map(c => ({
    id: uuidFrom(`cert:${v.id}:${c.id}`),
    prestador_id: uuidFrom(v.providerId),
    nome: c.type,
    arquivo: files[`cert:${c.id}`]?.path ?? null,
    valido_ate: c.expiresAt || null,
  }));

export const referenciaRows = (v: ProviderVerification): ReferenciaRow[] =>
  v.application.experience.references
    .filter(r => r.name.trim())
    .map((r, i) => ({ id: uuidFrom(`ref:${v.id}:${i}`), prestador_id: uuidFrom(v.providerId), nome: r.name, telefone: r.phone || null }));

// ================================ banco → app ==================================
export interface RemoteSnapshot {
  perfis: PerfilRow[];
  condominios: CondominioRow[];
  prestadores: PrestadorRow[];
  servicos: ServicoRow[];
  pedidos: PedidoRow[];
  pagamentos: PagamentoRow[];
  eventos: EventoPagamentoRow[];
  contestacoes: ContestacaoRow[];
  laudos: LaudoRow[];
  avaliacoes: AvaliacaoRow[];
  mensagens: MensagemRow[];
  notificacoes: NotificacaoRow[];
  verificacoes: VerificacaoRow[];
  certificados: CertificadoRow[];
  referencias: ReferenciaRow[];
}

export interface KnownUsers {
  contractors: ContractorUser[];
  providers: ProviderUser[];
  admin: AdminUser;
}

const FROM_DECISAO: Record<NonNullable<ContestacaoRow['decisao']>, NonNullable<JobDispute['resolution']>> = {
  liberar_tecnico: 'liberar', reembolso_parcial: 'parcial', reembolso_total: 'total',
};

/** Monta os pedidos das telas a partir das linhas do banco (local = cópia que este navegador já tinha) */
export const jobsFromRemote = (snap: RemoteSnapshot, known: KnownUsers, localJobs: ContractJob[]): ContractJob[] => {
  const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map(r => [r.id, r]));
  const perfis = byId(snap.perfis);
  const condos = byId(snap.condominios);
  const prestadores = byId(snap.prestadores);
  const servicos = byId(snap.servicos);
  const pays = new Map(snap.pagamentos.map(p => [p.pedido_id, p]));
  const disputes = new Map(snap.contestacoes.map(c => [c.pedido_id, c]));
  const laudos = new Map(snap.laudos.map(l => [l.pedido_id, l]));
  const reviewed = new Set(snap.avaliacoes.map(a => a.pedido_id));
  const eventsByPay = new Map<string, EventoPagamentoRow[]>();
  for (const e of snap.eventos) eventsByPay.set(e.pagamento_id, [...(eventsByPay.get(e.pagamento_id) ?? []), e]);
  const localById = new Map(localJobs.map(j => [j.id, j]));

  return snap.pedidos.map(row => {
    const id = row.codigo || appIdFrom(row.id);
    const local = localById.get(id);
    const contractorId = appIdFrom(row.sindico_id);
    const providerId = appIdFrom(row.prestador_id);
    const contractor = known.contractors.find(c => c.id === contractorId);
    const provider = known.providers.find(p => p.id === providerId);
    const condo = condos.get(row.condominio_id);
    const sindicoNome = perfis.get(row.sindico_id)?.nome ?? contractor?.name ?? local?.contractorName ?? 'Síndico';
    const condoName = condo?.nome ?? contractor?.condoName ?? local?.condoName ?? 'Condomínio';
    const servico = row.servico_id ? servicos.get(row.servico_id) : undefined;
    const marketService = COMPLETE_MARKET_SERVICES.find(s => serviceIdOf(s.id) === row.servico_id);

    const pay = pays.get(row.id);
    const amount = Number(pay?.valor_total ?? row.valor);
    const split = splitAmount(amount);
    // o pagamento pode estar atrasado em relação ao pedido (ex.: RLS não deixou o síndico gravá-lo):
    // vale o mais avançado entre o pagamento do banco, a cópia local e o que o status do pedido implica
    const openDispute = snap.contestacoes.find(c => c.pedido_id === row.id && !c.decisao);
    const escrowStatus = [
      pay ? fromDbStatusPagamento(pay.status) : 'pendente_pagamento',
      local?.escrowPayment.status,
      escrowImpliedBy(row.status),
      // contestação aberta no banco segura o dinheiro, mesmo que o pagamento não tenha sido atualizado
      openDispute ? 'em_contestacao' as EscrowStatus : undefined,
    ].filter((s): s is EscrowStatus => !!s).sort((a, b) => ESCROW_RANK[b] - ESCROW_RANK[a])[0];
    const refunded = Number(pay?.valor_reembolsado ?? 0);
    const events: EscrowEvent[] = (eventsByPay.get(pay?.id ?? '') ?? [])
      .slice()
      .sort((a, b) => ms(a.criado_em) - ms(b.criado_em))
      .map(e => ({ type: e.tipo as EscrowEvent['type'], at: iso(e.criado_em)!, ...(e.descricao ? { note: e.descricao } : {}) }));
    const sacado = events.find(e => e.type === 'sacado');
    const releasedNet = escrowStatus === 'liberado_ao_prestador'
      ? Number(pay?.valor_prestador ?? split.providerNet)
      : escrowStatus === 'reembolsado_parcial'
        ? splitAmount(amount - refunded).providerNet
        : undefined;

    const escrowPayment: EscrowPayment = {
      ...(local?.escrowPayment ?? {}),
      id: local?.escrowPayment.id ?? `pay-${id.replace(/^job-/, '')}`,
      jobId: id,
      amount,
      platformFee: Number(pay?.valor_taxa ?? split.platformFee),
      providerNet: Number(pay?.valor_prestador ?? split.providerNet),
      status: escrowStatus,
      method: ((pay?.forma as EscrowPayment['method']) ?? local?.escrowPayment.method ?? 'pix'),
      escrowCustodyCode: pay?.transacao_id ?? local?.escrowPayment.escrowCustodyCode ?? `IFX-${id}`,
      ...(pay?.pago_em ? { paidAt: iso(pay.pago_em) } : {}),
      ...(pay?.liberado_em ? { releasedAt: iso(pay.liberado_em) } : {}),
      ...(refunded > 0 ? { refundedAmount: refunded } : {}),
      ...(releasedNet !== undefined ? { releasedNet } : {}),
      ...(sacado ? { withdrawnAt: sacado.at } : {}),
      events: events.length ? events : local?.escrowPayment.events ?? [],
    };

    const disp = disputes.get(row.id);
    const dispute: JobDispute | undefined = disp
      ? {
          ...(local?.dispute ?? {}),
          reason: disp.motivo,
          description: disp.descricao,
          photo: local?.dispute?.photo ?? disp.fotos[0],
          openedAt: iso(disp.aberta_em)!,
          ...(disp.decisao ? {
            resolution: FROM_DECISAO[disp.decisao],
            resolvedAt: iso(disp.decidido_em) ?? undefined,
            refundAmount: Number(disp.valor_reembolso ?? 0),
            justification: disp.justificativa ?? undefined,
            decidedBy: perfis.get(disp.decidido_por ?? '')?.nome ?? local?.dispute?.decidedBy ?? known.admin.name,
          } : {}),
          audit: local?.dispute?.audit ?? [
            { at: iso(disp.aberta_em)!, by: cleanName(sindicoNome), action: 'aberta', note: disp.motivo },
            ...(disp.decisao ? [{
              at: iso(disp.decidido_em) ?? iso(disp.aberta_em)!,
              by: perfis.get(disp.decidido_por ?? '')?.nome ?? known.admin.name,
              action: (disp.decisao === 'liberar_tecnico' ? 'liberado' : disp.decisao) as NonNullable<JobDispute['audit']>[number]['action'],
              note: disp.justificativa ?? undefined,
            }] : []),
          ],
        }
      : local?.dispute;

    const laudo = laudos.get(row.id);
    const scheduled = row.periodo || (local?.scheduledTime ?? '');
    const category = (servico?.categoria ?? marketService?.category ?? local?.category ?? provider?.categories[0] ?? 'Elétrica Predial & QGBT') as ServiceCategory;

    const job: ContractJob = {
      ...(local ?? {}),
      id,
      title: row.titulo,
      category,
      contractorId,
      contractorName: local?.contractorName ?? `${cleanName(sindicoNome)} (${condoName})`,
      condoName,
      condoAddress: condo?.endereco ?? row.local_exato ?? contractor?.condoAddress ?? '',
      providerId,
      providerName: prestadores.get(row.prestador_id ?? '')?.nome_exibicao ?? provider?.companyName ?? local?.providerName ?? 'Técnico',
      serviceId: local?.serviceId ?? marketService?.id,
      description: row.descricao,
      urgency: local?.urgency ?? 'normal',
      agreedPrice: Number(row.valor),
      scheduledDate: local?.scheduledDate || (row.status === 'aguardando_pagamento' && !local ? '' : isoToLocalDate(row.agendado_para)),
      scheduledTime: scheduled,
      status: fromDbStatusPedido(row.status, local),
      escrowPayment,
      createdAt: iso(row.criado_em)!,
      updatedAt: ms(local?.updatedAt) > ms(row.atualizado_em) ? local!.updatedAt : iso(row.atualizado_em)!,
      completionNotes: laudo?.descricao ?? local?.completionNotes,
      completionProofPhotos: local?.completionProofPhotos ?? laudo?.arquivos,
      contractorReviewed: reviewed.has(row.id) || !!local?.contractorReviewed,
      providerReviewed: !!local?.providerReviewed,
      approvalDeadline: iso(pay?.liberacao_auto_em) ?? local?.approvalDeadline
        ?? (row.status === 'aguardando_aprovacao' ? new Date(ms(row.atualizado_em) + APPROVAL_WINDOW_MS).toISOString() : undefined),
      dispute,
    };
    // o avanço automático é coisa do navegador do síndico; quem só observa não avança
    if (!local) job.autoAdvance = false;
    return job;
  });
};

export const notificationFromRow = (n: NotificacaoRow): NotificationItem => {
  const t = `${n.titulo} ${n.mensagem ?? ''}`.toLowerCase();
  const type: NotificationItem['type'] =
    /pagamento|reembolso|liberad|carteira/.test(t) ? 'payment'
      : /contest|ajuste|não aprovado|cancelad|problema/.test(t) ? 'warning'
        : /aprovad|concluí|enviado|aceita/.test(t) ? 'success'
          : 'info';
  return {
    id: `sb-notif-${n.id}`,
    userId: appIdFrom(n.usuario_id),
    title: n.titulo,
    message: n.mensagem ?? '',
    type,
    read: n.lida,
    createdAt: iso(n.criado_em)!,
  };
};

export const messageFromRow = (m: MensagemRow, perfis: Map<string, PerfilRow>, jobIdOf: (pedidoUuid: string) => string): ChatMessage => {
  const author = perfis.get(m.autor_id);
  const authorAppId = appIdFrom(m.autor_id);
  const isCentral = author?.perfil === 'admin' || authorAppId === ADMIN_APP_ID;
  return {
    id: `sb-msg-${m.id}`,
    jobId: jobIdOf(m.pedido_id),
    senderId: isCentral ? CENTRAL_ID : authorAppId,
    senderName: isCentral ? 'Central Indispense Fix' : author?.nome ?? 'Usuário',
    senderRole: isCentral ? 'intermediary' : author?.perfil === 'prestador' ? 'provider' : 'contractor',
    text: m.texto,
    timestamp: iso(m.criado_em)!,
  };
};

export const reviewFromRow = (r: AvaliacaoRow, jobs: ContractJob[]): Review | null => {
  const job = jobs.find(j => uuidFrom(j.id) === r.pedido_id);
  if (!job) return null;
  return {
    id: `sb-rev-${r.id}`,
    jobId: job.id,
    authorId: job.contractorId,
    authorName: `${cleanName(job.contractorName)} (Síndico)`,
    authorRole: 'contractor',
    targetId: appIdFrom(r.prestador_id),
    targetRole: 'provider',
    rating: r.nota,
    comment: r.comentario ?? '',
    createdAt: iso(r.criado_em)!,
  };
};

/** Usuário do app a partir do perfil do banco (contas de demo mantêm foto, portfólio etc.) */
export const userFromPerfil = (
  perfil: PerfilRow,
  extra: { condominio?: CondominioRow; prestador?: PrestadorRow },
  known: KnownUsers,
): AppUser => {
  const appId = appIdFrom(perfil.id);
  if (perfil.perfil === 'admin') return { ...known.admin, id: appId, name: perfil.nome, email: perfil.email };
  if (perfil.perfil === 'sindico') {
    const base = known.contractors.find(c => c.id === appId);
    const c = extra.condominio;
    return {
      ...(base ?? {
        position: 'Síndico(a) Morador', condoUnits: 0, document: '', createdAt: iso(perfil.criado_em) ?? new Date().toISOString(),
      }),
      id: appId,
      role: 'contractor',
      name: perfil.nome,
      email: perfil.email,
      phone: perfil.celular ?? base?.phone ?? '',
      condoName: c?.nome ?? base?.condoName ?? 'Meu condomínio',
      condoAddress: c?.endereco ?? base?.condoAddress ?? '',
    } as ContractorUser;
  }
  const base = known.providers.find(p => p.id === appId);
  const p = extra.prestador;
  return {
    ...(base ?? {
      companyName: p?.nome_exibicao ?? perfil.nome, tradeName: p?.nome_exibicao ?? perfil.nome, state: 'SP', rating: 0, reviewCount: 0,
      completedJobsCount: 0, verifiedBadges: { creaOrCft: false, technicalInsurance: false, cnpjActive: false, backgroundChecked: false },
      bio: '', emergencyAvailable: false, document: p?.cnpj ?? p?.cpf ?? '', createdAt: iso(perfil.criado_em) ?? new Date().toISOString(),
      city: p?.cidades[0] ?? 'Marília', categories: p?.especialidades ?? [],
    }),
    id: appId,
    role: 'provider',
    name: perfil.nome,
    email: perfil.email,
    phone: perfil.celular ?? base?.phone ?? '',
    ...(p ? { verificationStatus: base && p.status_verificacao === 'aprovado' && !base.verificationStatus ? undefined : fromDbStatusVerificacao(p.status_verificacao) } : {}),
  } as ProviderUser;
};

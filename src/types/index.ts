export type UserRole = 'admin' | 'contractor' | 'provider';

export interface BaseUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  phone: string;
  document: string; // CPF or CNPJ
  createdAt: string;
}

export interface AdminUser extends BaseUser {
  role: 'admin';
  title: string;
  department: string;
  accessLevel: 'master';
}

export type AppUser = AdminUser | ContractorUser | ProviderUser;

export interface CorporateUnit {
  id: string;
  name: string;
  type: 'condo_residencial' | 'condo_casas' | 'condo_comercial';
  address: string;
  code: string;
}

export interface ContractorUser extends BaseUser {
  role: 'contractor';
  condoName: string;
  condoAddress: string;
  condoUnits: number;
  condoBlocks?: number;
  position: 'Síndico(a) Morador' | 'Síndico(a) Profissional' | 'Administradora' | 'Gerente Predial' | 'Gestor de Facilities' | 'Diretor de Operações' | 'Engenheiro de Manutenção';
  companyGroup?: string;
  corporateUnits?: CorporateUnit[];
  activeUnitId?: string;
}

export interface ProviderUser extends BaseUser {
  role: 'provider';
  companyName: string;
  tradeName: string; // Nome fantasia
  categories: string[];
  city: string;
  state: string;
  rating: number;
  reviewCount: number;
  completedJobsCount: number;
  verifiedBadges: {
    creaOrCft: boolean;
    technicalInsurance: boolean; // Seguro RC Profissional
    cnpjActive: boolean;
    backgroundChecked: boolean;
  };
  technicalRegistry?: string; // Ex: CREA-SP 5069281726 ou CFT-BR 20491
  bio: string;
  hourlyRateEstimate?: number;
  emergencyAvailable: boolean;
  coverImage?: string;
  portfolio?: Array<{
    title: string;
    image: string;
    desc: string;
    tag?: string;
  }>;
  /** Cadastro novo passa por verificação; sem este campo = prestador já homologado */
  verificationStatus?: VerificationStatus;
  verificationId?: string;
}

// ---------------------------------------------------------------------------
// Cadastro e verificação do prestador (tudo simulado, guardado no localStorage)
// ---------------------------------------------------------------------------
export type VerificationStatus = 'pendente' | 'em_analise' | 'aprovado' | 'reprovado' | 'ajuste';
export type Specialty = 'eletrica' | 'hidraulica' | 'ar' | 'portoes' | 'pintura' | 'seguranca' | 'elevadores';

export interface VerificationFile {
  name: string;
  kind: 'image' | 'pdf';
  /** imagem comprimida (data URL). PDFs guardam só o nome no modo demo. */
  dataUrl?: string;
}

export interface ProviderCertificate {
  id: string;
  type: string;
  file?: VerificationFile;
  /** AAAA-MM-DD */
  expiresAt?: string;
}

export interface ProviderApplication {
  personal: { fullName: string; cpf: string; birthDate: string; phone: string; phoneVerified: boolean; email: string };
  business: {
    kind: 'mei' | 'empresa';
    cnpj: string;
    companyName: string;
    specialties: Specialty[];
    cities: string;
    radiusKm: number;
    yearsExperience: number;
  };
  document: {
    type: 'rg' | 'cnh';
    front?: VerificationFile;
    back?: VerificationFile;
    legibility: 'pendente' | 'ok' | 'borrado';
    /** dados lidos do documento (leitura automática simulada); ausente = conferir manualmente */
    ocr?: { fullName: string; cpf: string; birthDate: string };
  };
  biometrics: {
    consent: boolean;
    selfie?: VerificationFile;
    similarity?: number;
    liveness: 'aprovada' | 'nao_realizada';
    method?: 'camera' | 'upload' | 'demo';
  };
  experience: { certificates: ProviderCertificate[]; portfolio: VerificationFile[]; references: Array<{ name: string; phone: string }> };
  compliance: {
    addressProof?: VerificationFile;
    criminalRecord?: VerificationFile;
    payout: { kind: 'pix' | 'banco'; pixKey: string; bank: string; agency: string; account: string };
  };
  termsAccepted: boolean;
}

export type VerificationAuditAction = 'enviado' | 'analise_iniciada' | 'aprovado' | 'reprovado' | 'ajuste_solicitado' | 'reenviado';

export interface VerificationAudit {
  at: string;
  by: string;
  action: VerificationAuditAction;
  note?: string;
}

export interface ProviderVerification {
  id: string;
  providerId: string;
  status: VerificationStatus;
  submittedAt: string;
  updatedAt: string;
  application: ProviderApplication;
  checklist: { identity: boolean; documents: boolean; certificates: boolean; background: boolean };
  /** última decisão do analista */
  decision?: { reason?: string; items?: string[]; message?: string };
  audit: VerificationAudit[];
}

export type ServiceCategory = 
  | 'Elétrica Predial & QGBT'
  | 'Hidráulica, Barriletes & Bombas de Recalque'
  | 'Manutenção e Auditoria de Elevadores'
  | 'Portaria Remota, CFTV & Interfonia'
  | 'Restauração de Fachadas & Impermeabilização'
  | 'Prevenção de Incêndio (AVCB & SPDA)'
  | 'Elétrica Predial & Subestações'
  | 'Elétrica Predial'
  | 'Hidráulica & Barriletes'
  | 'Alvenaria & Fachadas'
  | 'CFTV & Interfonia'
  | 'Climatização & PMOC'
  | 'Elevadores & Acessibilidade'
  | 'Prevenção Contra Incêndio (AVCB)'
  | 'Portões & Automatização'
  | 'Pintura & Impermeabilização'
  | 'Ar Condicionado & Exaustão';

export interface ServiceOffering {
  id: string;
  providerId: string;
  category: ServiceCategory;
  title: string;
  description: string;
  basePrice: number;
  priceType: 'fixed' | 'per_hour' | 'inspection_fee';
  estimatedHours: number;
  isActive: boolean;
}

export interface AvailabilitySlot {
  id: string;
  dayOfWeek: number; // 0 to 6
  startTime: string; // "08:00"
  endTime: string;   // "18:00"
  isAvailable: boolean;
}

export type JobStatus = 
  | 'triagem_indispense'  // Em Aberto / Triagem Indispense Fix
  | 'solicitado'          // Solicitação enviada / triagem inicial
  | 'em_negociacao'       // Conversando/ajustando escopo e preço com a mediação
  | 'agendado'            // Horário confirmado e pagamento garantido
  | 'tecnico_a_caminho'   // Técnico em deslocamento até o local
  | 'em_execucao'         // Prestador no local executando
  | 'aguardando_vistoria' // Prestador marcou conclusão; cliente precisa aprovar
  | 'concluido'           // Cliente aprovou, pagamento liberado
  | 'cancelado';          // Cancelado

/**
 * Status financeiro (independente do status do serviço):
 * pendente_pagamento → Aguardando pagamento
 * retido_escrow      → Pago – em custódia
 * liberado_ao_prestador → Liberado ao técnico
 * em_contestacao     → Em contestação (retido até a mediação)
 * estornado          → Reembolsado (total)
 * reembolsado_parcial → Reembolsado (parcial) — parte volta ao condomínio, parte vai ao técnico
 */
export type EscrowStatus =
  | 'pendente_pagamento'
  | 'retido_escrow'
  | 'liberado_ao_prestador'
  | 'em_contestacao'
  | 'estornado'
  | 'reembolsado_parcial';

export type EscrowEventType =
  | 'pago'
  | 'custodia'
  | 'aguardando_aprovacao'
  | 'contestado'
  | 'liberado'
  | 'liberado_automatico'
  | 'reembolso_parcial'
  | 'reembolso_total'
  | 'sacado';

export interface EscrowEvent {
  type: EscrowEventType;
  at: string;
  note?: string;
}

export interface EscrowPayment {
  id: string;
  jobId: string;
  amount: number;       // valor pago pelo condomínio
  platformFee: number;  // taxa da plataforma
  providerNet: number;  // valor que o técnico recebe
  status: EscrowStatus;
  method: 'pix' | 'boleto' | 'cartao';
  paidAt?: string;
  releasedAt?: string;
  escrowCustodyCode: string;
  /** valor devolvido ao condomínio (reembolso total ou parcial) */
  refundedAmount?: number;
  /** valor líquido efetivamente liberado ao técnico */
  releasedNet?: number;
  /** técnico já transferiu para a conta dele */
  withdrawnAt?: string;
  /** linha do tempo do dinheiro */
  events?: EscrowEvent[];
  /** transação no gateway Indispense Pay */
  gateway?: GatewayRef;
}

/** Dados da transação aprovada no gateway (nunca o número do cartão) */
export interface GatewayRef {
  chargeId: string;
  method: 'pix' | 'card';
  paidAt: string;
  installments: number;
  e2eId?: string;
  txid?: string;
  brand?: string;
  last4?: string;
  authorizationCode?: string;
  nsu?: string;
}

export interface JobDispute {
  reason: string;
  description: string;
  photo?: string;
  openedAt: string;
  resolution?: 'liberar' | 'parcial' | 'total';
  resolvedAt?: string;
  /** valor devolvido ao condomínio na decisão (reembolso parcial/total) */
  refundAmount?: number;
  /** justificativa obrigatória da equipe de mediação */
  justification?: string;
  decidedBy?: string;
  /** trilha de auditoria da contestação */
  audit?: Array<{ at: string; by: string; action: 'aberta' | 'liberado' | 'reembolso_parcial' | 'reembolso_total'; note?: string }>;
}

export interface ContractJob {
  id: string;
  title: string;
  category: ServiceCategory;
  contractorId: string;
  contractorName: string;
  condoName: string;
  condoAddress: string;
  providerId: string;
  providerName: string;
  serviceId?: string;
  description: string;
  urgency: 'baixa' | 'normal' | 'alta' | 'emergencial';
  agreedPrice: number;
  scheduledDate: string; // "2026-10-05"
  scheduledTime: string; // "09:00"
  status: JobStatus;
  escrowPayment: EscrowPayment;
  createdAt: string;
  updatedAt: string;
  photos?: string[];
  completionNotes?: string;
  completionProofPhotos?: string[];
  contractorReviewed: boolean;
  providerReviewed: boolean;
  /** Demo: avança as etapas automaticamente após o pagamento */
  autoAdvance?: boolean;
  /** Prazo para o síndico aprovar; depois disso o pagamento é liberado automaticamente */
  approvalDeadline?: string;
  /** Contestação aberta pelo síndico */
  dispute?: JobDispute;
}

export interface Review {
  id: string;
  jobId: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  targetId: string;
  targetRole: UserRole;
  rating: number; // 1-5
  comment: string;
  criteria?: {
    punctuality: number;
    cleanliness: number;
    technicalStandard: number; // ABNT / Normas
  };
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  jobId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole | 'intermediary';
  text: string;
  timestamp: string;
  proposalUpdate?: {
    newPrice?: number;
    newDate?: string;
    newTime?: string;
    status: 'proposta' | 'aceita' | 'recusada';
  };
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'payment';
  read: boolean;
  linkJobId?: string;
  createdAt: string;
}

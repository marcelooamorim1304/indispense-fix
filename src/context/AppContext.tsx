import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
  AdminUser,
  AppUser,
  ContractorUser, 
  ProviderUser, 
  UserRole, 
  ServiceOffering, 
  AvailabilitySlot, 
  ContractJob, 
  ChatMessage, 
  NotificationItem, 
  Review,
  JobStatus
} from '../types';
import { 
  DEMO_ADMIN,
  DEMO_CONTRACTORS, 
  DEMO_PROVIDERS, 
  INITIAL_SERVICES, 
  INITIAL_AVAILABILITY, 
  INITIAL_CONTRACTS, 
  INITIAL_MESSAGES, 
  INITIAL_NOTIFICATIONS, 
  INITIAL_REVIEWS 
} from '../data/mockData';
import { splitAmount, normalizePayment, APPROVAL_WINDOW_MS } from '../lib/escrow';
import { EscrowEvent, EscrowEventType, EscrowPayment, GatewayRef, ProviderApplication, ProviderVerification, VerificationStatus } from '../types';
import { SEED_PENDING_PROVIDERS, SEED_VERIFICATIONS } from '../data/verificationSeed';
import { SPECIALTIES, specialtyCategory } from '../lib/verification';
import { payClient } from '../lib/payClient';
import { toCents, type SettlementStatus } from '../lib/gateway-core';

const withEvent = (p: EscrowPayment, type: EscrowEventType, note?: string, at = new Date().toISOString()): EscrowPayment => ({
  ...p,
  events: [...(p.events ?? []), { type, at, ...(note ? { note } : {}) } as EscrowEvent],
});

export interface LoginResponse {
  success: boolean;
  message?: string;
  role?: UserRole;
}

interface StoredCredential {
  email: string;
  password?: string;
  role: UserRole;
  userId: string;
}

interface AppContextType {
  currentUser: AppUser | null;
  currentRole: UserRole;
  allContractors: ContractorUser[];
  allProviders: ProviderUser[];
  services: ServiceOffering[];
  availability: AvailabilitySlot[];
  jobs: ContractJob[];
  messages: Record<string, ChatMessage[]>;
  /** Apenas as notificações do usuário logado */
  notifications: NotificationItem[];
  reviews: Review[];
  unreadNotifsCount: number;
  
  // Auth methods
  login: (identifier: string, password?: string, role?: UserRole) => LoginResponse;
  loginAsDemo: (role: UserRole) => void;
  registerContractor: (data: Omit<ContractorUser, 'id' | 'createdAt' | 'role'>, password?: string) => void;
  registerProvider: (data: Omit<ProviderUser, 'id' | 'createdAt' | 'role' | 'rating' | 'reviewCount' | 'completedJobsCount'>, password?: string) => void;
  logout: () => void;
  switchRole: () => void;

  // Job & Escrow lifecycle
  createJobRequest: (request: {
    providerId: string;
    serviceId?: string;
    title: string;
    category: any;
    description: string;
    urgency: 'baixa' | 'normal' | 'alta' | 'emergencial';
    agreedPrice: number;
  }) => string; // returns jobId
  
  acceptJobRequest: (jobId: string) => void;
  declineJobRequest: (jobId: string) => void;
  
  confirmScheduleAndEscrowPayment: (
    jobId: string, 
    date: string, 
    time: string, 
    paymentMethod: 'pix' | 'boleto' | 'cartao',
    customPrice?: number,
    gateway?: GatewayRef
  ) => void;

  startJobExecution: (jobId: string) => void;
  setTechnicianOnTheWay: (jobId: string) => void;
  updateJobStatus: (jobId: string, status: JobStatus) => void;
  submitJobCompletion: (jobId: string, notes: string, proofFiles?: string[]) => void;
  approveJobAndReleaseEscrow: (jobId: string, automatic?: boolean) => void;

  // Custódia
  openDispute: (jobId: string, data: { reason: string; description: string; photo?: string }) => void;
  resolveDispute: (
    jobId: string,
    outcome: 'liberar' | 'parcial' | 'total',
    opts?: { refundPercent?: number; refundAmount?: number; justification?: string },
  ) => void;
  expireApprovalDeadline: (jobId: string) => void;
  withdrawProviderBalance: (providerId: string) => number;
  /** Demo: alterna entre a visão do síndico e a do técnico */
  switchDemoView: (role: 'contractor' | 'provider', jobId?: string) => void;

  // Provider Catalog Management
  addServiceOffering: (service: Omit<ServiceOffering, 'id' | 'providerId'>) => void;
  updateServiceOffering: (id: string, service: Partial<ServiceOffering>) => void;
  deleteServiceOffering: (id: string) => void;
  
  // Provider Availability
  updateAvailabilitySlots: (slots: AvailabilitySlot[]) => void;

  // Chat
  sendChatMessage: (
    jobId: string, 
    text: string, 
    proposal?: { newPrice?: number; newDate?: string; newTime?: string; status: 'proposta' | 'aceita' | 'recusada' }
  ) => void;

  // Reviews
  submitReview: (
    jobId: string, 
    rating: number, 
    comment: string, 
    criteria?: { punctuality: number; cleanliness: number; technicalStandard: number }
  ) => void;

  // Notifications
  markNotificationAsRead: (id: string) => void;
  clearAllNotifications: () => void;

  // Interactive Negotiation Chat (RF10/RF11)
  isNegotiationOpen: boolean;
  negotiatingProvider: ProviderUser | null;
  openNegotiationChat: (provider?: ProviderUser) => void;
  closeNegotiationChat: () => void;
  pendingNegotiatedBooking: { provider: ProviderUser; agreedPrice: number; description?: string } | null;
  startNegotiatedBooking: (provider: ProviderUser, agreedPrice: number, description?: string) => void;
  clearNegotiatedBooking: () => void;

  // Pedido em foco na tela "Ordens Ativas"
  trackedJobId: string | null;
  setTrackedJobId: (id: string | null) => void;

  // Demo
  resetDemo: () => void;
  demoStepMs: number;

  // Cadastro e verificação do prestador
  verifications: ProviderVerification[];
  submitProviderApplication: (a: ProviderApplication, password: string) => void;
  resubmitProviderApplication: (verificationId: string, a: ProviderApplication) => void;
  startVerificationReview: (id: string) => void;
  updateVerificationChecklist: (id: string, checklist: ProviderVerification['checklist']) => void;
  decideVerification: (id: string, decision: 'aprovado' | 'reprovado' | 'ajuste', payload?: { reason?: string; items?: string[]; message?: string }) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

/** Data local no formato AAAA-MM-DD (toISOString usa UTC e "pula" o dia à noite no Brasil) */
export const toLocalISODate = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const formatBRL = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** "2026-11-25" + "09:00" → "25/11 às 09:00"; horários não-numéricos (plantão) ficam como estão */
export const formatSchedule = (date: string, time: string) => {
  const [, m, d] = (date || '').split('-');
  const day = d && m ? `${d}/${m}` : date;
  if (!time) return day;
  return /^\d{1,2}:\d{2}$/.test(time) ? `${day} às ${time}` : `${day} · ${time}`;
};

/** Intervalo entre etapas no avanço automático da demo (ms). Ajustável em localStorage "indispense_demo_step_ms". */
export const getDemoStepMs = () => {
  try {
    const v = Number(localStorage.getItem('indispense_demo_step_ms'));
    if (v >= 1000) return v;
  } catch { /* ignora */ }
  const fromEnv = Number(import.meta.env.VITE_DEMO_STEP_MS);
  return fromEnv >= 1000 ? fromEnv : 8000;
};

const uid = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const loadJSON = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

// v4: dados de demo com datas relativas a hoje (versões antigas são descartadas)
const STORAGE_KEYS = {
  CURRENT_USER: 'indispense_user_v4',
  PROVIDERS: 'indispense_providers_v4',
  CONTRACTORS: 'indispense_contractors_v4',
  SERVICES: 'indispense_services_v4',
  AVAILABILITY: 'indispense_avail_v4',
  JOBS: 'indispense_jobs_v4',
  MESSAGES: 'indispense_messages_v4',
  NOTIFS: 'indispense_notifs_v4',
  REVIEWS: 'indispense_reviews_v4',
  CREDENTIALS: 'indispense_credentials_v4',
  // v5: cadastros de demo com validação cruzada (documento × dados informados)
  VERIFICATIONS: 'indispense_verifications_v5',
  PROVIDER_DRAFT: 'indispense_provider_draft_v4',
};
export const PROVIDER_DRAFT_KEY = STORAGE_KEYS.PROVIDER_DRAFT;

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Default to Síndico Roberto Matos (or restored from storage) for immediate interactive experience
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // fallback
      }
    }
    return DEMO_CONTRACTORS[0];
  });

  const [allContractors, setAllContractors] = useState<ContractorUser[]>(() =>
    loadJSON(STORAGE_KEYS.CONTRACTORS, DEMO_CONTRACTORS)
  );

  const [allProviders, setAllProviders] = useState<ProviderUser[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.PROVIDERS);
    // cadastros da fila de verificação (demo) entram no FIM da lista: allProviders[0] segue sendo o técnico da demo
    // fila recriada do zero → prestadores da fila voltam ao estado inicial (status coerente com a fila)
    const freshQueue = !localStorage.getItem(STORAGE_KEYS.VERIFICATIONS);
    const withSeeds = (list: ProviderUser[]) => {
      const base = freshQueue ? list.filter(p => !SEED_PENDING_PROVIDERS.some(s => s.id === p.id)) : list;
      return [...base, ...SEED_PENDING_PROVIDERS.filter(s => !base.some(p => p.id === s.id))];
    };
    if (!saved) return withSeeds(DEMO_PROVIDERS);
    try {
      // coerência da demo: o admin (Marcelo Amorim) nunca é prestador — remove cadastros de teste com esse nome
      const parsed: ProviderUser[] = withSeeds((JSON.parse(saved) as ProviderUser[]).filter(p => p.name.trim() !== DEMO_ADMIN.name));
      // Ensure demo providers always receive the latest contextual photos
      return parsed.map((p) => {
        const demo = DEMO_PROVIDERS.find((d) => d.id === p.id);
        if (demo) {
          return {
            ...p,
            avatar: demo.avatar,
            coverImage: demo.coverImage || p.coverImage,
            portfolio: demo.portfolio || p.portfolio,
          };
        }
        return p;
      });
    } catch {
      return withSeeds(DEMO_PROVIDERS);
    }
  });

  // Fila de verificação de prestadores (cadastro + análise do admin)
  const [verifications, setVerifications] = useState<ProviderVerification[]>(() =>
    loadJSON(STORAGE_KEYS.VERIFICATIONS, SEED_VERIFICATIONS)
  );
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.VERIFICATIONS, JSON.stringify(verifications));
    } catch (e) {
      console.warn('[Verificação] armazenamento do navegador cheio; os dados ficam só nesta sessão.', e);
    }
  }, [verifications]);

  const [services, setServices] = useState<ServiceOffering[]>(() =>
    loadJSON(STORAGE_KEYS.SERVICES, INITIAL_SERVICES)
  );

  const [availability, setAvailability] = useState<AvailabilitySlot[]>(() =>
    loadJSON(STORAGE_KEYS.AVAILABILITY, INITIAL_AVAILABILITY)
  );

  const [jobs, setJobs] = useState<ContractJob[]>(() =>
    loadJSON(STORAGE_KEYS.JOBS, INITIAL_CONTRACTS)
      // coerência: descarta pedidos cujo prestador/condomínio não existe mais, ou cujo "prestador" é o admin
      .filter(j =>
        allProviders.some(p => p.id === j.providerId) &&
        allContractors.some(c => c.id === j.contractorId) &&
        j.providerName.trim() !== DEMO_ADMIN.name &&
        !j.providerName.startsWith(`${DEMO_ADMIN.name} ·`))
      .map(j => ({
      ...j,
      escrowPayment: normalizePayment(j.escrowPayment, j),
      // pedidos de exemplo aguardando aprovação ganham o prazo de 3 dias
      approvalDeadline: j.approvalDeadline ?? (j.status === 'aguardando_vistoria'
        ? new Date(new Date(j.updatedAt).getTime() + APPROVAL_WINDOW_MS).toISOString()
        : undefined),
    }))
  );

  // Espelho síncrono de `jobs`: permite encadear ações no mesmo clique
  // (ex.: criar o chamado e já confirmar o pagamento) sem ler estado antigo.
  const jobsRef = useRef<ContractJob[]>(jobs);
  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);
  const findJob = (jobId: string) => jobsRef.current.find(j => j.id === jobId);

  const [messages, setMessages] = useState<Record<string, ChatMessage[]>>(() =>
    loadJSON(STORAGE_KEYS.MESSAGES, INITIAL_MESSAGES)
  );

  const [allNotifications, setNotifications] = useState<NotificationItem[]>(() =>
    loadJSON(STORAGE_KEYS.NOTIFS, INITIAL_NOTIFICATIONS)
  );

  const [reviews, setReviews] = useState<Review[]>(() =>
    loadJSON(STORAGE_KEYS.REVIEWS, INITIAL_REVIEWS)
  );

  // Negotiation Drawer State (RF10/RF11)
  const [isNegotiationOpen, setIsNegotiationOpen] = useState(false);
  const [negotiatingProvider, setNegotiatingProvider] = useState<ProviderUser | null>(null);
  const [pendingNegotiatedBooking, setPendingNegotiatedBooking] = useState<{
    provider: ProviderUser;
    agreedPrice: number;
    description?: string;
  } | null>(null);

  const openNegotiationChat = (provider?: ProviderUser) => {
    setNegotiatingProvider(provider || allProviders[0]);
    setIsNegotiationOpen(true);
  };

  const closeNegotiationChat = () => {
    setIsNegotiationOpen(false);
  };

  const startNegotiatedBooking = (provider: ProviderUser, agreedPrice: number, description?: string) => {
    setIsNegotiationOpen(false);
    setPendingNegotiatedBooking({
      provider,
      agreedPrice,
      description,
    });
  };

  const clearNegotiatedBooking = () => {
    setPendingNegotiatedBooking(null);
  };

  // Sync to LocalStorage
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(currentUser));
    } else {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    }
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.JOBS, JSON.stringify(jobs));
  }, [jobs]);

  // Custódia → gateway: avisa o Indispense Pay quando o dinheiro é contestado,
  // liberado, estornado ou transferido ao técnico (a API é idempotente).
  const settlementSent = useRef<Record<string, string>>({});
  useEffect(() => {
    for (const j of jobs) {
      const p = j.escrowPayment;
      const g = p.gateway;
      if (!g) continue;
      const status: SettlementStatus | null =
        p.withdrawnAt ? 'paid_out'
        : p.status === 'liberado_ao_prestador' ? 'released'
        : p.status === 'reembolsado_parcial' ? 'partial'
        : p.status === 'estornado' ? 'refunded'
        : p.status === 'em_contestacao' ? 'disputed'
        : null;
      if (!status || settlementSent.current[g.chargeId] === status) continue;
      settlementSent.current[g.chargeId] = status;
      void payClient.settle(g.chargeId, {
        status,
        providerNet: toCents(p.releasedNet ?? (status === 'released' || status === 'paid_out' ? p.providerNet : 0)),
        refunded: toCents(p.refundedAmount ?? 0),
      });
    }
  }, [jobs]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SERVICES, JSON.stringify(services));
  }, [services]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.AVAILABILITY, JSON.stringify(availability));
  }, [availability]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.MESSAGES, JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.NOTIFS, JSON.stringify(allNotifications));
  }, [allNotifications]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.REVIEWS, JSON.stringify(reviews));
  }, [reviews]);

  // Antes, novos cadastros não eram salvos e sumiam ao recarregar a página
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CONTRACTORS, JSON.stringify(allContractors));
  }, [allContractors]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PROVIDERS, JSON.stringify(allProviders));
  }, [allProviders]);

  const currentRole: UserRole = currentUser?.role || 'contractor';

  // Cada usuário vê somente as próprias notificações
  const notifications = currentUser
    ? allNotifications.filter(n => n.userId === currentUser.id)
    : [];
  const unreadNotifsCount = notifications.filter(n => !n.read).length;

  // Auth Functions with 3 Pre-Configured Profiles + Dynamic Accounts
  const login = (identifier: string, password?: string, role?: UserRole): LoginResponse => {
    const trimmedUser = identifier.trim();
    const cleanPwd = password ? password.trim() : '';

    // =========================================================================
    // Perfil 1: Administrador Master (Dono da Plataforma)
    // Credenciais: Usuário AmorimZ13 | Senha: Amorim@13
    // Acesso: Visão administrativa global do marketplace (gerenciamento e supervisão).
    // =========================================================================
    if (
      trimmedUser.toLowerCase() === 'amorimz13' || 
      trimmedUser.toLowerCase() === 'admin@indispensefix.com.br' ||
      trimmedUser.toLowerCase() === 'marcelo.amorim'
    ) {
      if (cleanPwd && cleanPwd !== 'Amorim@13') {
        return { 
          success: false, 
          message: 'Senha incorreta para a conta de Administrador Master.' 
        };
      }
      setCurrentUser(DEMO_ADMIN);
      return { success: true, role: 'admin' };
    }

    // =========================================================================
    // Perfil 3: Prestador Credenciado (Empresa Técnica)
    // Credenciais: Usuário Amorim@13 | Senha: @Luna133
    // Acesso: Painel do prestador para visualizar chamados e status de ordens de serviço.
    // =========================================================================
    if (
      trimmedUser.toLowerCase() === 'amorim@13' || 
      trimmedUser.toLowerCase() === 'eletrica@demo.indispensefix.com.br' ||
      trimmedUser.toLowerCase() === 'rafael.nogueira'
    ) {
      if (cleanPwd && cleanPwd !== '@Luna133') {
        return { 
          success: false, 
          message: 'Senha incorreta para a conta de Prestador Credenciado.' 
        };
      }
      const p = allProviders[0];
      setCurrentUser(p);
      return { success: true, role: 'provider' };
    }

    // =========================================================================
    // Perfil 2: Contratante / Síndico (Condomínio)
    // Credenciais de Demonstração: carlos.mendes@mirantedospinheiros.com.br / sindico
    // Acesso: Visualização focada em solicitar manutenções, acompanhar pedidos e gerenciar condomínio.
    // =========================================================================
    if (
      trimmedUser.toLowerCase() === 'carlos.mendes@mirantedospinheiros.com.br' ||
      trimmedUser.toLowerCase() === 'carlos.mendes' ||
      trimmedUser.toLowerCase() === 'sindico' ||
      trimmedUser.toLowerCase() === 'condominio' ||
      (role === 'contractor' && !trimmedUser)
    ) {
      if (cleanPwd && cleanPwd !== 'Amorim@13' && cleanPwd !== 'sindico123' && cleanPwd !== '123456') {
        return { 
          success: false, 
          message: 'Senha incorreta para a conta de Síndico/Condomínio.' 
        };
      }
      const c = allContractors[0];
      setCurrentUser(c);
      return { success: true, role: 'contractor' };
    }

    // =========================================================================
    // 4. Verificação de Usuários Cadastrados Dinamicamente (Registro)
    // =========================================================================
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CREDENTIALS);
      const list: StoredCredential[] = raw ? JSON.parse(raw) : [];
      const match = list.find(item => item.email.toLowerCase() === trimmedUser.toLowerCase());
      if (match) {
        if (match.password && match.password !== cleanPwd) {
          return {
            success: false,
            message: 'Senha incorreta. Verifique suas credenciais.',
          };
        }
        if (match.role === 'contractor') {
          const c = allContractors.find(u => u.id === match.userId || u.email.toLowerCase() === match.email.toLowerCase()) || allContractors[0];
          setCurrentUser(c);
          return { success: true, role: 'contractor' };
        } else {
          const p = allProviders.find(u => u.id === match.userId || u.email.toLowerCase() === match.email.toLowerCase()) || allProviders[0];
          setCurrentUser(p);
          return { success: true, role: 'provider' };
        }
      }
    } catch {
      // Fallback
    }

    // Contas de demonstração (dados de exemplo) entram com a senha padrão de teste "123456".
    // Antes, QUALQUER e-mail existente entrava com QUALQUER senha.
    const lowered = trimmedUser.toLowerCase();
    const demoContractor = DEMO_CONTRACTORS.find(c => c.email.toLowerCase() === lowered);
    const demoProvider = DEMO_PROVIDERS.find(p => p.email.toLowerCase() === lowered);
    if ((demoContractor || demoProvider) && cleanPwd === '123456') {
      if (demoContractor) {
        setCurrentUser(allContractors.find(c => c.id === demoContractor.id) || demoContractor);
        return { success: true, role: 'contractor' };
      }
      setCurrentUser(allProviders.find(p => p.id === demoProvider!.id) || demoProvider!);
      return { success: true, role: 'provider' };
    }

    return {
      success: false,
      message: 'Usuário ou senha incorretos. Verifique suas credenciais.',
    };
  };

  const loginAsDemo = (role: UserRole) => {
    if (role === 'admin') {
      setCurrentUser(DEMO_ADMIN);
    } else if (role === 'contractor') {
      setCurrentUser(allContractors[0]);
    } else {
      setCurrentUser(allProviders[0]);
    }
  };

  /**
   * Demo: troca entre síndico e técnico DO MESMO pedido (o informado, ou o pedido em foco).
   * Sem pedido, usa as contas padrão da demonstração.
   */
  const switchDemoView = (role: 'contractor' | 'provider', jobId?: string) => {
    const job = jobsRef.current.find(j => j.id === (jobId ?? trackedJobIdRef.current));
    if (jobId) setTrackedJobId(jobId);
    if (role === 'provider') {
      setCurrentUser(allProviders.find(p => p.id === job?.providerId) ?? allProviders[0]);
    } else {
      setCurrentUser(allContractors.find(c => c.id === job?.contractorId) ?? allContractors[0]);
    }
  };

  const registerContractor = (data: Omit<ContractorUser, 'id' | 'createdAt' | 'role'>, pwd?: string) => {
    const newUser: ContractorUser = {
      ...data,
      id: `user-contractor-${Date.now()}`,
      role: 'contractor',
      createdAt: new Date().toISOString(),
    };
    setAllContractors(prev => [newUser, ...prev]);
    setCurrentUser(newUser);

    if (pwd) {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.CREDENTIALS);
        const list: StoredCredential[] = raw ? JSON.parse(raw) : [];
        list.push({
          email: data.email,
          password: pwd,
          role: 'contractor',
          userId: newUser.id,
        });
        localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(list));
      } catch (e) {
        console.error(e);
      }
    }
  };

  const registerProvider = (data: Omit<ProviderUser, 'id' | 'createdAt' | 'role' | 'rating' | 'reviewCount' | 'completedJobsCount'>, pwd?: string) => {
    const newProvider: ProviderUser = {
      ...data,
      id: `user-provider-${Date.now()}`,
      role: 'provider',
      rating: 5.0,
      reviewCount: 0,
      completedJobsCount: 0,
      createdAt: new Date().toISOString(),
    };
    setAllProviders(prev => [newProvider, ...prev]);
    setCurrentUser(newProvider);

    if (pwd) {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.CREDENTIALS);
        const list: StoredCredential[] = raw ? JSON.parse(raw) : [];
        list.push({
          email: data.email,
          password: pwd,
          role: 'provider',
          userId: newProvider.id,
        });
        localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(list));
      } catch (e) {
        console.error(e);
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Cadastro e verificação do prestador
  // ---------------------------------------------------------------------------
  const ADMIN_ID = DEMO_ADMIN.id;
  const analystName = () => (currentUser?.role === 'admin' ? currentUser.name : 'Equipe Indispense Fix');

  const providerFieldsFrom = (a: ProviderApplication) => {
    const main = a.business.specialties[0];
    const mainLabel = SPECIALTIES.find(s => s.id === main)?.label ?? 'Manutenção';
    const company = a.business.kind === 'empresa' && a.business.companyName.trim() ? a.business.companyName.trim() : a.personal.fullName.trim();
    return {
      name: a.personal.fullName.trim(),
      email: a.personal.email.trim().toLowerCase(),
      phone: a.personal.phone,
      document: a.business.kind === 'empresa' ? a.business.cnpj : a.personal.cpf,
      companyName: company,
      tradeName: a.business.kind === 'empresa' ? company : `${a.personal.fullName.trim()} · ${mainLabel}`,
      categories: a.business.specialties.map(specialtyCategory),
      city: a.business.cities.split(',')[0]?.trim() || 'Marília',
    };
  };

  const notify = (userId: string, title: string, message: string, type: NotificationItem['type'] = 'info') =>
    setNotifications(prev => [{ id: uid('notif'), userId, title, message, type, read: false, createdAt: new Date().toISOString() }, ...prev]);

  /** Prestador envia o cadastro: cria a conta (em análise), entra logado e o pedido vai para a fila do admin */
  const submitProviderApplication = (a: ProviderApplication, password: string) => {
    const now = new Date().toISOString();
    const providerId = `user-provider-${Date.now()}`;
    const verificationId = `ver-${Date.now().toString().slice(-6)}`;
    const provider: ProviderUser = {
      id: providerId,
      role: 'provider',
      ...providerFieldsFrom(a),
      state: 'SP',
      rating: 0,
      reviewCount: 0,
      completedJobsCount: 0,
      createdAt: now,
      verifiedBadges: { creaOrCft: false, technicalInsurance: false, cnpjActive: false, backgroundChecked: false },
      bio: `${a.business.yearsExperience} anos de experiência · atende ${a.business.cities} (raio de ${a.business.radiusKm} km).`,
      emergencyAvailable: false,
      verificationStatus: 'pendente',
      verificationId,
    };
    const verification: ProviderVerification = {
      id: verificationId,
      providerId,
      status: 'pendente',
      submittedAt: now,
      updatedAt: now,
      application: a,
      checklist: { identity: false, documents: false, certificates: false, background: false },
      audit: [{ at: now, by: provider.name, action: 'enviado' }],
    };
    // no FIM da lista (allProviders[0] é o técnico padrão da demo)
    setAllProviders(prev => [...prev, provider]);
    setVerifications(prev => [verification, ...prev]);
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CREDENTIALS);
      const list: StoredCredential[] = raw ? JSON.parse(raw) : [];
      localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify([
        ...list.filter(c => c.email.toLowerCase() !== provider.email),
        { email: provider.email, password, role: 'provider', userId: providerId },
      ]));
    } catch { /* ignora */ }
    notify(ADMIN_ID, 'Novo cadastro para verificação', `${provider.name} enviou o cadastro de prestador.`, 'info');
    notify(providerId, 'Cadastro enviado', 'Recebemos seus documentos. A análise leva até 2 dias úteis.', 'success');
    setCurrentUser(provider);
  };

  /** Prestador reenvia após "Solicitar ajuste" */
  const resubmitProviderApplication = (verificationId: string, a: ProviderApplication) => {
    const now = new Date().toISOString();
    const v = verifications.find(x => x.id === verificationId);
    if (!v) return;
    setVerifications(prev => prev.map(x => x.id !== verificationId ? x : {
      ...x, application: a, status: 'pendente', updatedAt: now,
      audit: [...x.audit, { at: now, by: a.personal.fullName, action: 'reenviado', note: x.decision?.items?.join(', ') }],
    }));
    setAllProviders(prev => prev.map(p => p.id === v.providerId ? { ...p, ...providerFieldsFrom(a), verificationStatus: 'pendente' } : p));
    setCurrentUser(cu => (cu && cu.id === v.providerId ? { ...(cu as ProviderUser), ...providerFieldsFrom(a), verificationStatus: 'pendente' } : cu));
    notify(ADMIN_ID, 'Documentos reenviados', `${a.personal.fullName} reenviou os documentos pedidos.`, 'info');
  };

  const setProviderStatus = (providerId: string, status: VerificationStatus, extra: Partial<ProviderUser> = {}) => {
    setAllProviders(prev => prev.map(p => (p.id === providerId ? { ...p, verificationStatus: status, ...extra } : p)));
    setCurrentUser(cu => (cu && cu.id === providerId ? { ...(cu as ProviderUser), verificationStatus: status, ...extra } : cu));
  };

  /** Admin abre um cadastro pendente: passa a "Em análise" */
  const startVerificationReview = (id: string) => {
    const v = verifications.find(x => x.id === id);
    if (!v || v.status !== 'pendente') return;
    const now = new Date().toISOString();
    setVerifications(prev => prev.map(x => x.id !== id ? x : {
      ...x, status: 'em_analise', updatedAt: now, audit: [...x.audit, { at: now, by: analystName(), action: 'analise_iniciada' }],
    }));
    setProviderStatus(v.providerId, 'em_analise');
    notify(v.providerId, 'Cadastro em análise', 'Um analista começou a revisar seus documentos.', 'info');
  };

  const updateVerificationChecklist = (id: string, checklist: ProviderVerification['checklist']) =>
    setVerifications(prev => prev.map(x => (x.id === id ? { ...x, checklist } : x)));

  /** Primeiro chamado do prestador recém-aprovado (marketplace simulado) */
  const FIRST_JOBS: Record<string, { title: string; description: string; price: number }> = {
    eletrica: { title: 'Troca de tomadas queimadas no salão de festas', description: 'Três tomadas do salão de festas pararam de funcionar e uma está com marca de queimado.', price: 280 },
    hidraulica: { title: 'Vazamento na torneira do jardim', description: 'Torneira do jardim pingando sem parar; registro também com vazamento.', price: 190 },
    ar: { title: 'Limpeza do ar-condicionado da portaria', description: 'Split da portaria com cheiro forte e gelando pouco.', price: 240 },
    portoes: { title: 'Portão da garagem travando', description: 'Portão basculante trava no meio do curso desde ontem.', price: 320 },
    pintura: { title: 'Retoque de pintura no hall do bloco B', description: 'Marcas e descascados na parede do hall de entrada.', price: 450 },
    seguranca: { title: 'Recarga de extintores do subsolo', description: 'Quatro extintores do subsolo com a carga vencida.', price: 360 },
    elevadores: { title: 'Vistoria do elevador social', description: 'Elevador social parando desnivelado no 3º andar.', price: 520 },
  };

  const decideVerification = (
    id: string,
    decision: 'aprovado' | 'reprovado' | 'ajuste',
    payload: { reason?: string; items?: string[]; message?: string } = {},
  ) => {
    const v = verifications.find(x => x.id === id);
    if (!v) return;
    const now = new Date().toISOString();
    const action = decision === 'aprovado' ? 'aprovado' : decision === 'reprovado' ? 'reprovado' : 'ajuste_solicitado';
    const note =
      decision === 'reprovado' ? payload.reason
      : decision === 'ajuste' ? `${(payload.items ?? []).join(', ')} — ${payload.message ?? ''}`
      : payload.message ? `Aprovado com checklist incompleto. Justificativa: ${payload.message}` : 'Checklist completo';
    setVerifications(prev => prev.map(x => x.id !== id ? x : {
      ...x, status: decision, updatedAt: now, decision: payload,
      audit: [...x.audit, { at: now, by: analystName(), action, note }],
    }));

    if (decision === 'aprovado') {
      const a = v.application;
      setProviderStatus(v.providerId, 'aprovado', {
        categories: a.business.specialties.map(specialtyCategory),
        verifiedBadges: { creaOrCft: true, technicalInsurance: false, cnpjActive: a.business.kind === 'empresa' || !!a.business.cnpj, backgroundChecked: true },
        portfolio: a.experience.portfolio.filter(p => p.dataUrl).map(p => ({ title: p.name.replace(/\.\w+$/, ''), image: p.dataUrl!, desc: '' })),
      });
      notify(v.providerId, 'Cadastro aprovado! 🎉', 'Você recebeu o selo "Cadastro verificado" e já pode receber chamados.', 'success');

      // primeiro chamado da especialidade aprovada (de outro condomínio da demo)
      const spec = a.business.specialties[0] ?? 'eletrica';
      const tpl = FIRST_JOBS[spec] ?? FIRST_JOBS.eletrica;
      const contractor = allContractors.find(c => c.id === 'user-contractor-2') ?? allContractors[0];
      const jobId = `job-${Date.now().toString().slice(-5)}`;
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const job: ContractJob = {
        id: jobId,
        title: tpl.title,
        category: specialtyCategory(spec) as ContractJob['category'],
        contractorId: contractor.id,
        contractorName: `${contractor.name} (${contractor.condoName})`,
        condoName: contractor.condoName,
        condoAddress: contractor.condoAddress,
        providerId: v.providerId,
        providerName: providerFieldsFrom(a).tradeName,
        description: tpl.description,
        urgency: 'normal',
        agreedPrice: tpl.price,
        scheduledDate: toLocalISODate(tomorrow),
        scheduledTime: '09:00',
        status: 'solicitado',
        escrowPayment: {
          id: `pay-${jobId.replace('job-', '')}`,
          jobId,
          ...splitAmount(tpl.price),
          status: 'pendente_pagamento',
          method: 'pix',
          escrowCustodyCode: `IFX-${jobId.replace('job-', '')}-CUST`,
          events: [],
        },
        createdAt: new Date(Date.now() + 1000).toISOString(),
        updatedAt: new Date(Date.now() + 1000).toISOString(),
        contractorReviewed: false,
        providerReviewed: false,
      };
      jobsRef.current = [job, ...jobsRef.current];
      setJobs(prev => [job, ...prev]);
      notify(v.providerId, 'Seu primeiro chamado chegou', `${contractor.condoName}: ${tpl.title}.`, 'info');
    } else if (decision === 'reprovado') {
      setProviderStatus(v.providerId, 'reprovado');
      notify(v.providerId, 'Cadastro não aprovado', payload.reason ?? 'Seu cadastro não foi aprovado.', 'warning');
    } else {
      setProviderStatus(v.providerId, 'ajuste');
      notify(v.providerId, 'Ajuste necessário no cadastro', `Reenvie: ${(payload.items ?? []).join(', ')}.`, 'warning');
    }
  };

  const [trackedJobId, setTrackedJobId] = useState<string | null>(null);
  const trackedJobIdRef = useRef<string | null>(null);
  trackedJobIdRef.current = trackedJobId;
  const demoStepMs = getDemoStepMs();

  /** Volta todos os dados ao estado inicial da demonstração */
  const resetDemo = () => {
    Object.values(STORAGE_KEYS).forEach(k => {
      try { localStorage.removeItem(k); } catch { /* ignora */ }
    });
    // limpa também versões antigas dos dados (v1–v3, com datas fixas)
    try {
      Object.keys(localStorage)
        .filter(k => /^indispense_.*_v[0-3]$/.test(k) || k === 'indispense_verifications_v4')
        .forEach(k => localStorage.removeItem(k));
    } catch { /* ignora */ }
    // os dados iniciais são recriados no reload, com datas relativas a hoje
    // zera também as transações do gateway (keepalive: a requisição sobrevive ao reload)
    void payClient.resetLedger();
    window.location.reload();
  };

  const logout = () => {
    setCurrentUser(null);
  };

  const switchRole = () => {
    if (currentRole === 'admin') {
      setCurrentUser(allContractors[0]);
    } else if (currentRole === 'contractor') {
      setCurrentUser(allProviders[0]);
    } else {
      setCurrentUser(DEMO_ADMIN);
    }
  };

  // Job & Escrow operations
  const createJobRequest = (request: {
    providerId: string;
    serviceId?: string;
    title: string;
    category: any;
    description: string;
    urgency: 'baixa' | 'normal' | 'alta' | 'emergencial';
    agreedPrice: number;
  }): string => {
    const contractor = (currentUser?.role === 'contractor' ? currentUser : allContractors[0]) as ContractorUser;
    const provider = allProviders.find(p => p.id === request.providerId) || allProviders[0];
    const jobId = `job-${Date.now().toString().slice(-5)}`;

    const newJob: ContractJob = {
      id: jobId,
      title: request.title,
      category: request.category,
      contractorId: contractor.id,
      contractorName: `${contractor.name} (${contractor.condoName})`,
      condoName: contractor.condoName,
      condoAddress: contractor.condoAddress,
      providerId: provider.id,
      providerName: provider.companyName,
      serviceId: request.serviceId,
      description: request.description,
      urgency: request.urgency,
      agreedPrice: request.agreedPrice,
      scheduledDate: '',
      scheduledTime: '',
      status: 'triagem_indispense',
      escrowPayment: {
        id: `pay-${Date.now().toString().slice(-5)}`,
        jobId,
        ...splitAmount(request.agreedPrice),
        events: [],
        status: 'pendente_pagamento',
        method: 'pix',
        escrowCustodyCode: `ESC-${Math.floor(1000 + Math.random() * 9000)}-${provider.companyName.slice(0, 4).toUpperCase()}-BR`,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      contractorReviewed: false,
      providerReviewed: false,
    };

    jobsRef.current = [newJob, ...jobsRef.current];
    setJobs(prev => [newJob, ...prev]);

    // Initial chat message from Central de Mediação
    const welcomeMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      jobId,
      senderId: 'indispense-central',
      senderName: 'Central de Mediação & Operações Indispense Fix',
      senderRole: 'intermediary',
      text: `Demanda recebida com sucesso pela Central Indispense Fix: "${request.title}" no ${contractor.condoName}. Iniciamos a triagem técnica e alinhamento com a equipe credenciada da ${provider.tradeName}.`,
      timestamp: new Date().toISOString(),
    };

    setMessages(prev => ({
      ...prev,
      [jobId]: [welcomeMsg]
    }));

    // Notify provider
    const notif: NotificationItem = {
      id: uid('notif'),
      userId: provider.id,
      title: 'Nova Solicitação de Serviço Recebida',
      message: `${contractor.condoName} solicitou "${request.title}". Verifique os detalhes e confirme a proposta.`,
      type: 'info',
      read: false,
      linkJobId: jobId,
      createdAt: new Date().toISOString(),
    };
    setNotifications(prev => [notif, ...prev]);

    return jobId;
  };

  const acceptJobRequest = (jobId: string) => {
    setJobs(prev => prev.map(job => {
      if (job.id === jobId) {
        return {
          ...job,
          // Já pago → vai direto para agendado; senão aguarda o pagamento do síndico
          status: job.escrowPayment.status === 'retido_escrow' ? 'agendado' : 'em_negociacao',
          updatedAt: new Date().toISOString()
        };
      }
      return job;
    }));

    const job = findJob(jobId);
    if (job) {
      // System message
      postSystemMessage(jobId, 'Proposta aceita pelo prestador! Agora você pode agendar a data conveniente e realizar o depósito seguro em escrow.');
      // Notify contractor
      setNotifications(prev => [
        {
          id: uid('notif'),
          userId: job.contractorId,
          title: 'Solicitação Aceita pelo Prestador',
          message: `${job.providerName} aceitou atender o serviço "${job.title}". Prossiga com o agendamento e pagamento em escrow.`,
          type: 'success',
          read: false,
          linkJobId: jobId,
          createdAt: new Date().toISOString()
        },
        ...prev
      ]);
    }
  };

  /** Cancela o pedido; se havia dinheiro retido, ele é estornado e o síndico é avisado */
  const cancelJob = (jobId: string, reason: string) => {
    const job = findJob(jobId);
    setJobs(prev => prev.map(j => {
      if (j.id !== jobId) return j;
      return {
        ...j,
        status: 'cancelado',
        autoAdvance: false,
        updatedAt: new Date().toISOString(),
        escrowPayment: j.escrowPayment.status === 'retido_escrow' || j.escrowPayment.status === 'em_contestacao'
          ? withEvent({ ...j.escrowPayment, status: 'estornado', refundedAmount: j.escrowPayment.amount }, 'reembolso_total', 'Pedido cancelado')
          : j.escrowPayment,
      };
    }));
    if (!job) return;
    const refunded = job.escrowPayment.status === 'retido_escrow' || job.escrowPayment.status === 'em_contestacao';
    postSystemMessage(jobId, `Pedido cancelado. ${reason}${refunded ? ` O valor de ${formatBRL(job.agreedPrice)} foi estornado.` : ''}`);
    setNotifications(prev => [
      {
        id: uid('notif'),
        userId: job.contractorId,
        title: 'Pedido cancelado',
        message: `"${job.title}" foi cancelado.${refunded ? ` ${formatBRL(job.agreedPrice)} estornados.` : ''}`,
        type: 'warning',
        read: false,
        linkJobId: jobId,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  // ---------------------------------------------------------------------------
  // Contestação e mediação (simuladas)
  // ---------------------------------------------------------------------------
  const openDispute = (jobId: string, data: { reason: string; description: string; photo?: string }) => {
    const job = findJob(jobId);
    if (!job || job.escrowPayment.status !== 'retido_escrow') return;
    const now = new Date().toISOString();
    setJobs(prev => prev.map(j => j.id !== jobId ? j : {
      ...j,
      autoAdvance: false,
      updatedAt: now,
      dispute: { ...data, openedAt: now, audit: [{ at: now, by: j.contractorName.replace(/\s*\(.*\)$/, ''), action: 'aberta', note: data.reason }] },
      escrowPayment: withEvent({ ...j.escrowPayment, status: 'em_contestacao' }, 'contestado', data.reason, now),
    }));
    jobsRef.current = jobsRef.current.map(j => j.id === jobId ? { ...j, escrowPayment: { ...j.escrowPayment, status: 'em_contestacao' } } : j);
    postSystemMessage(jobId, `Problema relatado: "${data.reason}". O valor de ${formatBRL(job.escrowPayment.amount)} fica retido até a mediação da Indispense Fix.`);
    setNotifications(prev => [
      { id: uid('notif'), userId: job.contractorId, title: 'Contestação registrada', message: `O pagamento de "${job.title}" ficará retido até resolvermos o problema.`, type: 'warning', read: false, linkJobId: jobId, createdAt: now },
      { id: uid('notif'), userId: job.providerId, title: 'Serviço contestado', message: `${job.condoName} relatou: "${data.reason}". O valor fica retido até a mediação.`, type: 'warning', read: false, linkJobId: jobId, createdAt: now },
      ...prev,
    ]);
  };

  /**
   * Mediação (só o ADMIN decide): liberar ao técnico, reembolso parcial (valor ou %) ou total.
   * Justificativa obrigatória — fica na trilha de auditoria e vai para síndico e técnico.
   */
  const resolveDispute = (
    jobId: string,
    outcome: 'liberar' | 'parcial' | 'total',
    opts: { refundPercent?: number; refundAmount?: number; justification?: string } = {},
  ) => {
    const job = findJob(jobId);
    if (!job || job.escrowPayment.status !== 'em_contestacao') return;
    const now = new Date().toISOString();
    const p = job.escrowPayment;
    const by = currentUser?.role === 'admin' ? currentUser.name : 'Equipe Indispense Fix';
    const justification = (opts.justification ?? '').trim();
    const refundPercent = opts.refundPercent ?? 50;

    let next: EscrowPayment;
    let msg: string;
    let contractorMsg: string;
    let providerMsg: string;
    if (outcome === 'liberar') {
      next = withEvent({ ...p, status: 'liberado_ao_prestador', releasedAt: now, releasedNet: p.providerNet }, 'liberado', 'Decisão da mediação', now);
      msg = `Mediação concluída: o serviço foi considerado adequado e o pagamento de ${formatBRL(p.amount)} foi liberado ao técnico.`;
      contractorMsg = `Mediação concluída. O pagamento foi liberado ao técnico.`;
      providerMsg = `Mediação a seu favor: ${formatBRL(p.providerNet)} liberados na sua carteira.`;
    } else if (outcome === 'parcial') {
      const raw = opts.refundAmount ?? (p.amount * refundPercent) / 100;
      const refund = Math.round(Math.min(p.amount - 0.01, Math.max(0.01, raw)) * 100) / 100;
      const releasedNet = splitAmount(p.amount - refund).providerNet;
      // linha do tempo e chat aparecem para o síndico: só o reembolso sobre o total pago
      next = withEvent({ ...p, status: 'reembolsado_parcial', releasedAt: now, refundedAmount: refund, releasedNet }, 'reembolso_parcial', `${formatBRL(refund)} devolvidos ao condomínio`, now);
      msg = `Mediação concluída com acordo: ${formatBRL(refund)} devolvidos ao condomínio e o restante (${formatBRL(p.amount - refund)}) liberado ao técnico.`;
      contractorMsg = `Você recebeu ${formatBRL(refund)} de reembolso parcial.`;
      providerMsg = `Mediação com acordo: ${formatBRL(releasedNet)} liberados na sua carteira.`;
    } else {
      next = withEvent({ ...p, status: 'estornado', refundedAmount: p.amount }, 'reembolso_total', 'Decisão da mediação', now);
      msg = `Mediação concluída: ${formatBRL(p.amount)} devolvidos integralmente ao condomínio.`;
      contractorMsg = `Você recebeu o reembolso total de ${formatBRL(p.amount)}.`;
      providerMsg = `A mediação decidiu pelo reembolso total ao condomínio.`;
    }

    const refundAmount = next.refundedAmount ?? 0;
    const action = outcome === 'liberar' ? 'liberado' : outcome === 'parcial' ? 'reembolso_parcial' : 'reembolso_total';
    setJobs(prev => prev.map(j => j.id !== jobId ? j : {
      ...j,
      status: outcome === 'total' ? 'cancelado' : 'concluido',
      updatedAt: now,
      dispute: j.dispute ? {
        ...j.dispute,
        resolution: outcome,
        resolvedAt: now,
        refundAmount,
        justification,
        decidedBy: by,
        audit: [...(j.dispute.audit ?? []), { at: now, by, action, note: justification }],
      } : j.dispute,
      escrowPayment: next,
    }));
    jobsRef.current = jobsRef.current.map(j => j.id === jobId ? { ...j, escrowPayment: next } : j);
    const why = justification ? ` Justificativa: ${justification}` : '';
    postSystemMessage(jobId, `${msg}${why}`);
    setNotifications(prev => [
      { id: uid('notif'), userId: job.contractorId, title: 'Contestação resolvida', message: `${contractorMsg}${why}`, type: 'payment', read: false, linkJobId: jobId, createdAt: now },
      { id: uid('notif'), userId: job.providerId, title: 'Contestação resolvida', message: `${providerMsg}${why}`, type: 'payment', read: false, linkJobId: jobId, createdAt: now },
      ...prev,
    ]);
  };

  /** Demo: faz o prazo de aprovação acabar agora (a liberação automática acontece em seguida) */
  const expireApprovalDeadline = (jobId: string) => {
    const past = new Date(Date.now() - 1000).toISOString();
    setJobs(prev => prev.map(j => j.id === jobId ? { ...j, approvalDeadline: past } : j));
    jobsRef.current = jobsRef.current.map(j => j.id === jobId ? { ...j, approvalDeadline: past } : j);
  };

  /** Técnico transfere o saldo disponível para a conta dele (simulado) */
  const withdrawProviderBalance = (providerId: string): number => {
    const now = new Date().toISOString();
    let total = 0;
    setJobs(prev => prev.map(j => {
      const p = j.escrowPayment;
      const released = (p.status === 'liberado_ao_prestador' || p.status === 'reembolsado_parcial') && (p.releasedNet ?? 0) > 0;
      if (j.providerId !== providerId || !released || p.withdrawnAt) return j;
      total += p.releasedNet ?? 0;
      return { ...j, escrowPayment: withEvent({ ...p, withdrawnAt: now }, 'sacado', undefined, now) };
    }));
    // calcula o total a partir do espelho (setJobs é assíncrono)
    return jobsRef.current
      .filter(j => j.providerId === providerId && !j.escrowPayment.withdrawnAt && (j.escrowPayment.status === 'liberado_ao_prestador' || j.escrowPayment.status === 'reembolsado_parcial'))
      .reduce((acc, j) => acc + (j.escrowPayment.releasedNet ?? 0), 0) || total;
  };

  const declineJobRequest = (jobId: string) => {
    cancelJob(jobId, 'O prestador não pôde atender; vamos indicar outro técnico.');
  };

  const confirmScheduleAndEscrowPayment = (
    jobId: string, 
    date: string, 
    time: string, 
    paymentMethod: 'pix' | 'boleto' | 'cartao',
    customPrice?: number,
    gateway?: GatewayRef
  ) => {
    if (gateway) void payClient.attachReference(gateway.chargeId, jobId);
    const methodNote = gateway?.method === 'card'
      ? `${gateway.brand ?? 'Cartão'} final ${gateway.last4}${gateway.installments > 1 ? ` · ${gateway.installments}x` : ''}`
      : paymentMethod === 'pix' ? 'Pix' : paymentMethod === 'boleto' ? 'Boleto' : 'Cartão de crédito';
    setJobs(prev => prev.map(job => {
      if (job.id === jobId) {
        const finalPrice = customPrice || job.agreedPrice;
        const now = gateway?.paidAt ?? new Date().toISOString();
        const paid: EscrowPayment = {
          ...job.escrowPayment,
          ...splitAmount(finalPrice),
          status: 'retido_escrow',
          method: paymentMethod,
          paidAt: now,
          ...(gateway ? { gateway, escrowCustodyCode: gateway.chargeId } : {}),
        };

        return {
          ...job,
          status: 'triagem_indispense',
          agreedPrice: finalPrice,
          scheduledDate: date,
          scheduledTime: time,
          autoAdvance: true,
          updatedAt: now,
          escrowPayment: withEvent(withEvent(paid, 'pago', methodNote, now), 'custodia', undefined, now),
        };
      }
      return job;
    }));

    const job = findJob(jobId);
    if (job) {
      const amount = formatBRL(customPrice || job.agreedPrice);
      const when = formatSchedule(date, time);
      postSystemMessage(
        jobId,
        `Pagamento de ${amount} confirmado e guardado em garantia. Ele só é liberado ao prestador depois que você aprovar o serviço. Visita: ${when}.`
      );

      setNotifications(prev => [
        // Síndico: confirmação do pagamento
        {
          id: uid('notif'),
          userId: job.contractorId,
          title: 'Pagamento aprovado',
          message: `${amount} em garantia para "${job.title}". Visita: ${when}.`,
          type: 'payment',
          read: false,
          linkJobId: jobId,
          createdAt: new Date().toISOString(),
        },
        // Prestador: novo serviço pago
        {
          id: uid('notif'),
          userId: job.providerId,
          title: 'Novo serviço pago',
          message: `${job.condoName} agendou "${job.title}" para ${when}. O valor já está em garantia.`,
          type: 'payment',
          read: false,
          linkJobId: jobId,
          createdAt: new Date().toISOString(),
        },
        ...prev
      ]);
    }
  };

  const setTechnicianOnTheWay = (jobId: string) => {
    setJobs(prev => prev.map(job => {
      if (job.id === jobId) {
        return {
          ...job,
          status: 'tecnico_a_caminho',
          updatedAt: new Date().toISOString()
        };
      }
      return job;
    }));

    const job = findJob(jobId);
    if (job) {
      postSystemMessage(jobId, 'Técnico em deslocamento até o seu condomínio. Previsão de chegada em breve.');
      setNotifications(prev => [
        {
          id: uid('notif'),
          userId: job.contractorId,
          title: 'Técnico a Caminho!',
          message: `O especialista homologado está em rota para o ${job.condoName}.`,
          type: 'info',
          read: false,
          linkJobId: jobId,
          createdAt: new Date().toISOString(),
        },
        ...prev
      ]);
    }
  };

  const updateJobStatus = (jobId: string, status: JobStatus) => {
    if (status === 'cancelado') {
      cancelJob(jobId, 'Cancelamento feito pela administração.');
      return;
    }
    setJobs(prev => prev.map(job => {
      if (job.id === jobId) {
        return {
          ...job,
          status,
          updatedAt: new Date().toISOString()
        };
      }
      return job;
    }));
  };

  const startJobExecution = (jobId: string) => {
    setJobs(prev => prev.map(job => {
      if (job.id === jobId) {
        return {
          ...job,
          status: 'em_execucao',
          updatedAt: new Date().toISOString()
        };
      }
      return job;
    }));

    const job = findJob(jobId);
    if (job) {
      postSystemMessage(jobId, 'Técnico no local do condomínio. Execução do serviço iniciada.');
      setNotifications(prev => [
        {
          id: uid('notif'),
          userId: job.contractorId,
          title: 'Serviço em Execução',
          message: `${job.providerName} deu início aos trabalhos no ${job.condoName}.`,
          type: 'info',
          read: false,
          linkJobId: jobId,
          createdAt: new Date().toISOString(),
        },
        ...prev
      ]);
    }
  };

  const submitJobCompletion = (jobId: string, notes: string, proofFiles?: string[]) => {
    const now = new Date();
    const deadline = new Date(now.getTime() + APPROVAL_WINDOW_MS).toISOString();
    setJobs(prev => prev.map(job => {
      if (job.id === jobId) {
        return {
          ...job,
          status: 'aguardando_vistoria',
          completionNotes: notes,
          completionProofPhotos: proofFiles?.length ? proofFiles : ['Laudo_do_servico.pdf', 'Foto_do_servico.jpg'],
          approvalDeadline: deadline,
          updatedAt: now.toISOString(),
          escrowPayment: withEvent(job.escrowPayment, 'aguardando_aprovacao', undefined, now.toISOString()),
        };
      }
      return job;
    }));

    const job = findJob(jobId);
    if (job) {
      postSystemMessage(
        jobId,
        `O técnico concluiu o serviço e enviou o laudo. Você tem 3 dias para aprovar ou relatar um problema; depois disso o pagamento é liberado automaticamente.`
      );
      setNotifications(prev => [
        {
          id: uid('notif'),
          userId: job.contractorId,
          title: 'Serviço concluído — falta sua aprovação',
          message: `${job.providerName} finalizou "${job.title}" e enviou o laudo. Aprove para liberar o pagamento.`,
          type: 'success',
          read: false,
          linkJobId: jobId,
          createdAt: new Date().toISOString(),
        },
        ...prev
      ]);
    }
  };

  /** Libera o valor ao técnico. automatic = prazo de aprovação encerrado */
  const approveJobAndReleaseEscrow = (jobId: string, automatic = false) => {
    const job = findJob(jobId);
    // só libera dinheiro que está de fato em custódia (não pendente, não contestado)
    if (!job || job.escrowPayment.status !== 'retido_escrow') return;
    const now = new Date().toISOString();

    setJobs(prev => prev.map(j => {
      if (j.id === jobId) {
        return {
          ...j,
          status: 'concluido',
          autoAdvance: false,
          updatedAt: now,
          escrowPayment: withEvent({
            ...j.escrowPayment,
            status: 'liberado_ao_prestador',
            releasedAt: now,
            releasedNet: j.escrowPayment.providerNet,
          }, automatic ? 'liberado_automatico' : 'liberado', undefined, now),
        };
      }
      return j;
    }));
    jobsRef.current = jobsRef.current.map(j => (j.id === jobId ? { ...j, status: 'concluido' } : j));

    {
      postSystemMessage(
        jobId,
        automatic
          // chat é visto pelo síndico: só o valor total (a taxa é assunto do prestador)
          ? `O prazo de aprovação terminou sem contestação. O pagamento de ${formatBRL(job.escrowPayment.amount)} foi liberado ao técnico.`
          : `Serviço aprovado pelo síndico. O pagamento de ${formatBRL(job.escrowPayment.amount)} foi liberado ao técnico.`
      );
      setNotifications(prev => [
        {
          id: uid('notif'),
          userId: job.contractorId,
          // vira o toast do síndico: "Pagamento liberado ao técnico – R$ 140,00"
          title: `${automatic ? 'Pagamento liberado automaticamente' : 'Pagamento liberado ao técnico'} – ${formatBRL(job.escrowPayment.amount)}`,
          message: `"${job.title}"`,
          type: 'payment',
          read: false,
          linkJobId: jobId,
          createdAt: now,
        },
        ...prev,
      ]);

      // Increment completed jobs count for provider
      setAllProviders(prev => prev.map(p => {
        if (p.id === job.providerId) {
          return {
            ...p,
            completedJobsCount: p.completedJobsCount + 1
          };
        }
        return p;
      }));

      // Notify provider of payout release
      setNotifications(prev => [
        {
          id: uid('notif'),
          userId: job.providerId,
          title: 'Pagamento liberado',
          message: `${formatBRL(job.escrowPayment.providerNet)} de "${job.title}" estão disponíveis na sua carteira.`,
          type: 'success',
          read: false,
          linkJobId: jobId,
          createdAt: new Date().toISOString(),
        },
        ...prev
      ]);
    }
  };

  // Provider Service Catalog
  const addServiceOffering = (serviceData: Omit<ServiceOffering, 'id' | 'providerId'>) => {
    const providerId = currentUser?.id || allProviders[0].id;
    const newService: ServiceOffering = {
      ...serviceData,
      id: `srv-${Date.now().toString().slice(-4)}`,
      providerId,
    };
    setServices(prev => [newService, ...prev]);
  };

  const updateServiceOffering = (id: string, partial: Partial<ServiceOffering>) => {
    setServices(prev => prev.map(s => s.id === id ? { ...s, ...partial } : s));
  };

  const deleteServiceOffering = (id: string) => {
    setServices(prev => prev.filter(s => s.id !== id));
  };

  // Availability slots
  const updateAvailabilitySlots = (slots: AvailabilitySlot[]) => {
    setAvailability(slots);
  };

  // Chat
  const sendChatMessage = (
    jobId: string, 
    text: string, 
    proposal?: { newPrice?: number; newDate?: string; newTime?: string; status: 'proposta' | 'aceita' | 'recusada' }
  ) => {
    const sender = currentUser || allContractors[0];
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      jobId,
      senderId: sender.id,
      senderName: sender.name,
      senderRole: sender.role,
      text,
      timestamp: new Date().toISOString(),
      proposalUpdate: proposal,
    };

    setMessages(prev => ({
      ...prev,
      [jobId]: [...(prev[jobId] || []), newMsg]
    }));
  };

  // Mensagens automáticas de andamento: sempre enviadas pela Central, não pelo usuário logado
  const postSystemMessage = (jobId: string, text: string) => {
    const msg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      jobId,
      senderId: 'indispense-central',
      senderName: 'Central Indispense Fix',
      senderRole: 'intermediary',
      text,
      timestamp: new Date().toISOString(),
    };
    setMessages(prev => ({
      ...prev,
      [jobId]: [...(prev[jobId] || []), msg]
    }));
  };

  // Reviews
  const submitReview = (
    jobId: string, 
    rating: number, 
    comment: string, 
    criteria?: { punctuality: number; cleanliness: number; technicalStandard: number }
  ) => {
    const author = currentUser || allContractors[0];
    const job = findJob(jobId);
    if (!job) return;

    const isAuthorContractor = author.role === 'contractor';
    const targetId = isAuthorContractor ? job.providerId : job.contractorId;
    const targetRole: UserRole = isAuthorContractor ? 'provider' : 'contractor';

    const newReview: Review = {
      id: `rev-${Date.now()}`,
      jobId,
      authorId: author.id,
      authorName: author.name,
      authorRole: author.role,
      targetId,
      targetRole,
      rating,
      comment,
      criteria,
      createdAt: new Date().toISOString(),
    };

    setReviews(prev => [newReview, ...prev]);

    // Mark job as reviewed by author
    setJobs(prev => prev.map(j => {
      if (j.id === jobId) {
        return {
          ...j,
          contractorReviewed: isAuthorContractor ? true : j.contractorReviewed,
          providerReviewed: !isAuthorContractor ? true : j.providerReviewed,
        };
      }
      return j;
    }));

    // Update target rating if target is provider
    if (targetRole === 'provider') {
      setAllProviders(prev => prev.map(p => {
        if (p.id === targetId) {
          const newCount = p.reviewCount + 1;
          const newAvg = Number(((p.rating * p.reviewCount + rating) / newCount).toFixed(2));
          return {
            ...p,
            rating: newAvg,
            reviewCount: newCount,
          };
        }
        return p;
      }));
    }
  };

  const markNotificationAsRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const clearAllNotifications = () => {
    // Marca como lidas só as notificações do usuário atual
    setNotifications(prev => prev.map(n => (currentUser && n.userId === currentUser.id ? { ...n, read: true } : n)));
  };

  // ---------------------------------------------------------------------------
  // Demo: avança sozinho Recebido → Técnico a caminho → Em execução → Concluído
  // (para em "aguardando vistoria": quem aprova é o síndico)
  // ---------------------------------------------------------------------------
  const advanceRef = useRef({ setTechnicianOnTheWay, startJobExecution, approveJobAndReleaseEscrow });
  advanceRef.current = { setTechnicianOnTheWay, startJobExecution, approveJobAndReleaseEscrow };

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      for (const job of jobsRef.current) {
        const a = advanceRef.current;

        // Liberação automática: prazo de aprovação acabou e ninguém contestou
        if (
          job.status === 'aguardando_vistoria' &&
          job.escrowPayment.status === 'retido_escrow' &&
          job.approvalDeadline &&
          now >= new Date(job.approvalDeadline).getTime()
        ) {
          a.approveJobAndReleaseEscrow(job.id, true);
          continue;
        }

        // Avanço automático da demo — para em "Em execução": quem conclui é o técnico
        if (!job.autoAdvance || job.escrowPayment.status !== 'retido_escrow') continue;
        if (now - new Date(job.updatedAt).getTime() < demoStepMs) continue;
        if (job.status === 'triagem_indispense' || job.status === 'agendado') {
          a.setTechnicianOnTheWay(job.id);
        } else if (job.status === 'tecnico_a_caminho') {
          a.startJobExecution(job.id);
        } else {
          continue;
        }
        // Atualiza o espelho já, para não disparar duas vezes no mesmo ciclo
        jobsRef.current = jobsRef.current.map(j =>
          j.id === job.id ? { ...j, updatedAt: new Date().toISOString() } : j
        );
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [demoStepMs]);

  return (
    <AppContext.Provider
      value={{
        currentUser,
        currentRole,
        allContractors,
        allProviders,
        services,
        availability,
        jobs,
        messages,
        notifications,
        reviews,
        unreadNotifsCount,
        login,
        loginAsDemo,
        registerContractor,
        registerProvider,
        logout,
        switchRole,
        createJobRequest,
        acceptJobRequest,
        declineJobRequest,
        confirmScheduleAndEscrowPayment,
        setTechnicianOnTheWay,
        updateJobStatus,
        startJobExecution,
        submitJobCompletion,
        approveJobAndReleaseEscrow,
        addServiceOffering,
        updateServiceOffering,
        deleteServiceOffering,
        updateAvailabilitySlots,
        sendChatMessage,
        submitReview,
        markNotificationAsRead,
        clearAllNotifications,
        openDispute,
        resolveDispute,
        expireApprovalDeadline,
        withdrawProviderBalance,
        switchDemoView,
        verifications,
        submitProviderApplication,
        resubmitProviderApplication,
        startVerificationReview,
        updateVerificationChecklist,
        decideVerification,
        trackedJobId,
        setTrackedJobId,
        resetDemo,
        demoStepMs,
        isNegotiationOpen,
        negotiatingProvider,
        openNegotiationChat,
        closeNegotiationChat,
        pendingNegotiatedBooking,
        startNegotiatedBooking,
        clearNegotiatedBooking,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};

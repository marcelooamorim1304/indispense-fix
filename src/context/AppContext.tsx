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
import { toast } from 'sonner';
import { supabaseEnabled } from '../lib/supabase';
import { STORAGE_KEYS, loadJSON, saveJSON, removeKey, saveLocalCredential, checkLocalCredential, rekeyLocalCredential } from '../data/localRepo';
import * as remote from '../data/supabaseRepo';
import { jobsFromRemote, notificationFromRow, messageFromRow, reviewFromRow, userFromPerfil, eventKey, sameInstant, type RemoteSnapshot } from '../data/mappers';
import { registerAppIds, uuidFrom, appIdFrom, verificationIdOf, disputeIdOf } from '../data/ids';
import { DEMO_ACCOUNTS, demoPasswordFor } from '../data/demoAccounts';
import { placeholderDataUrl } from '../data/storageFiles';

const withEvent = (p: EscrowPayment, type: EscrowEventType, note?: string, at = new Date().toISOString()): EscrowPayment => ({
  ...p,
  events: [...(p.events ?? []), { type, at, ...(note ? { note } : {}) } as EscrowEvent],
});

export interface LoginResponse {
  success: boolean;
  message?: string;
  role?: UserRole;
}

/** De onde vêm os dados agora: Supabase, só o navegador (configuração) ou queda para o navegador (sem conexão) */
export interface DataStatus {
  mode: 'supabase' | 'local' | 'offline';
  /** Supabase ligado mas sem sessão ainda (tela de login) */
  sessionUserId?: string;
  lastSync?: string;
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
  login: (identifier: string, password?: string, role?: UserRole) => Promise<LoginResponse>;
  loginAsDemo: (role: UserRole) => Promise<void>;
  /** Supabase / navegador / offline — mostrado discretamente na tela */
  dataStatus: DataStatus;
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
  /** files: arquivos reais do laudo (vão para o Storage quando o Supabase está ligado) */
  submitJobCompletion: (jobId: string, notes: string, proofFiles?: string[], files?: File[]) => void;
  approveJobAndReleaseEscrow: (jobId: string, automatic?: boolean) => void;

  // Custódia
  /** photoFile: a foto em si (vai para o Storage); photo: o nome mostrado na tela */
  openDispute: (jobId: string, data: { reason: string; description: string; photo?: string; photoFile?: File }) => void;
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

// Armazenamento local (chaves, leitura/gravação): src/data/localRepo.ts
export const PROVIDER_DRAFT_KEY = STORAGE_KEYS.PROVIDER_DRAFT;
/** itens criados neste navegador que ainda não estão no Supabase (offline ou sem permissão) */
const PENDING_KEY = 'indispense_sb_pending';
type PendingSets = { jobs: string[]; notifs: string[]; msgs: string[]; reviews: string[]; verifications: string[] };
const emptyPending = (): PendingSets => ({ jobs: [], notifs: [], msgs: [], reviews: [], verifications: [] });

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Sem sessão salva → ninguém logado (o app mostra a tela de login).
  // Com Supabase: só restaura quem tem sessão do Supabase Auth salva (ou entrou offline).
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    if (supabaseEnabled) {
      let hasSession = false;
      try { hasSession = !!localStorage.getItem('indispense_sb_auth') || !!localStorage.getItem(STORAGE_KEYS.OFFLINE_LOGIN); } catch { /* ignora */ }
      if (!hasSession) return null;
    }
    const saved = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // fallback
      }
    }
    return null;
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

  // ===========================================================================
  // Supabase: sessão, leitura, gravação (write-through) e tempo real.
  // Tudo aqui é "melhor esforço": se falhar, as telas seguem com os dados do
  // navegador e um aviso discreto aparece (DataStatusPill).
  // ===========================================================================
  const [dataStatus, setDataStatus] = useState<DataStatus>({ mode: supabaseEnabled ? 'supabase' : 'local' });
  const sessionRef = useRef<remote.Session | null>(null);
  const pushCtx = useRef<remote.PushContext | null>(null);
  const jobSigs = useRef(new Map<string, string>());
  const prevJobs = useRef(new Map<string, ContractJob>());
  const syncedIds = useRef(new Set<string>()); // notificações/mensagens/avaliações já tratadas
  const holdDispute = useRef(new Set<string>()); // contestação esperando a foto subir
  const pending = useRef<PendingSets>(loadJSON<PendingSets>(PENDING_KEY, emptyPending()));
  const offlineWarned = useRef(false);
  const savePending = () => saveJSON(PENDING_KEY, pending.current);
  const addPending = (kind: keyof PendingSets, id: string) => {
    if (!pending.current[kind].includes(id)) { pending.current[kind].push(id); savePending(); }
  };
  const dropPending = (kind: keyof PendingSets, id: string) => {
    if (pending.current[kind].includes(id)) { pending.current[kind] = pending.current[kind].filter(x => x !== id); savePending(); }
  };

  /** Supabase respondendo e com sessão do MESMO usuário que está na tela */
  const remoteReady = () =>
    supabaseEnabled && !!sessionRef.current && !!pushCtx.current &&
    !!currentUserRef.current && uuidFrom(currentUserRef.current.id) === sessionRef.current.uid;

  const currentUserRef = useRef<AppUser | null>(currentUser);
  currentUserRef.current = currentUser;

  const goOffline = (why?: unknown) => {
    if (why) console.warn('[Supabase] sem conexão — seguindo com os dados do navegador', why);
    setDataStatus(s => (s.mode === 'local' ? s : { ...s, mode: 'offline' }));
    if (!offlineWarned.current) {
      offlineWarned.current = true;
      toast.warning('Sem conexão com o servidor', { description: 'A demo continua; os dados ficam salvos neste navegador.' });
    }
  };
  const handleResult = (r: remote.WriteResult) => { if (r === 'offline') goOffline(); };

  /** Ids de demo conhecidos, para traduzir uuid → id do app */
  registerAppIds([
    DEMO_ADMIN.id, ...DEMO_CONTRACTORS.map(c => c.id), ...DEMO_PROVIDERS.map(p => p.id), ...SEED_PENDING_PROVIDERS.map(p => p.id),
  ]);

  const knownUsers = () => ({ contractors: allContractorsRef.current, providers: allProvidersRef.current, admin: DEMO_ADMIN });
  const allContractorsRef = useRef(allContractors);
  allContractorsRef.current = allContractors;
  const allProvidersRef = useRef(allProviders);
  allProvidersRef.current = allProviders;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const notificationsRef = useRef(allNotifications);
  notificationsRef.current = allNotifications;
  const reviewsRef = useRef(reviews);
  reviewsRef.current = reviews;
  const verificationsRef = useRef(verifications);
  verificationsRef.current = verifications;

  /** Aplica o que veio do banco nas telas (sem reenviar de volta) */
  const applySnapshot = async (snap: RemoteSnapshot) => {
    const session = sessionRef.current;
    if (!session) return;
    registerAppIds(jobsRef.current.map(j => j.id));

    // usuários: novos cadastros vindos do banco + status de verificação
    const perfilById = new Map(snap.perfis.map(p => [p.id, p]));
    const known = knownUsers();
    const newProviders: ProviderUser[] = [];
    const providerPatch = new Map<string, Partial<ProviderUser>>();
    for (const pr of snap.prestadores) {
      const appId = appIdFrom(pr.id);
      const perfil = perfilById.get(pr.id);
      const local = known.providers.find(p => p.id === appId);
      if (local) {
        const status = pr.status_verificacao === 'pendencia_documento' ? 'ajuste' : pr.status_verificacao;
        if (local.verificationStatus && local.verificationStatus !== status) providerPatch.set(appId, { verificationStatus: status });
      } else if (perfil) {
        newProviders.push(userFromPerfil(perfil, { prestador: pr }, known) as ProviderUser);
      }
    }
    if (newProviders.length || providerPatch.size) {
      setAllProviders(prev => [
        ...prev.map(p => (providerPatch.has(p.id) ? { ...p, ...providerPatch.get(p.id) } : p)),
        ...newProviders.filter(n => !prev.some(p => p.id === n.id)),
      ]);
    }
    const newContractors = snap.perfis
      .filter(p => p.perfil === 'sindico' && !known.contractors.some(c => c.id === appIdFrom(p.id)))
      .map(p => userFromPerfil(p, { condominio: snap.condominios.find(c => c.sindico_id === p.id) }, known) as ContractorUser);
    if (newContractors.length) setAllContractors(prev => [...prev, ...newContractors.filter(n => !prev.some(c => c.id === n.id))]);

    // pedidos: o banco manda; ficam também os criados aqui que ainda não subiram
    const remoteJobs = jobsFromRemote(snap, { ...known, providers: [...known.providers, ...newProviders], contractors: [...known.contractors, ...newContractors] }, jobsRef.current);
    const remoteIds = new Set(remoteJobs.map(j => j.id));
    const keepLocal = jobsRef.current.filter(j => !remoteIds.has(j.id) && pending.current.jobs.includes(j.id));
    const merged = [...remoteJobs, ...keepLocal].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    for (const j of merged) { jobSigs.current.set(j.id, JSON.stringify(j)); prevJobs.current.set(j.id, j); }
    pushCtx.current = {
      session,
      remoteJobs: remoteIds,
      remoteEvents: new Set(snap.eventos.map(e => eventKey(e.pagamento_id, e.tipo, e.criado_em))),
      remoteDisputes: new Set(remoteJobs.filter(j => snap.contestacoes.some(c => c.pedido_id === uuidFrom(j.id))).map(j => j.id)),
      remoteLaudos: new Set(remoteJobs.filter(j => snap.laudos.some(l => l.pedido_id === uuidFrom(j.id))).map(j => j.id)),
    };
    jobsRef.current = merged;
    setJobs(merged);

    // notificações (as do banco + as que só existem aqui)
    const remoteNotifs = snap.notificacoes.map(notificationFromRow);
    const localNotifs = notificationsRef.current.filter(n => !n.id.startsWith('sb-') && pending.current.notifs.includes(n.id)
      && !remoteNotifs.some(r => r.userId === n.userId && r.title === n.title && sameInstant(r.createdAt, n.createdAt)));
    const notifs = [...remoteNotifs, ...localNotifs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    notifs.forEach(n => syncedIds.current.add(n.id));
    setNotifications(notifs);

    // mensagens
    const jobIdOf = (pedidoUuid: string) => merged.find(j => uuidFrom(j.id) === pedidoUuid)?.id ?? appIdFrom(pedidoUuid);
    const msgs: Record<string, ChatMessage[]> = {};
    for (const m of snap.mensagens.map(m => messageFromRow(m, perfilById, jobIdOf))) (msgs[m.jobId] ??= []).push(m);
    for (const list of Object.values(messagesRef.current)) {
      for (const m of list) {
        if (m.id.startsWith('sb-') || !pending.current.msgs.includes(m.id)) continue;
        const dup = (msgs[m.jobId] ?? []).some(r => r.text === m.text && sameInstant(r.timestamp, m.timestamp));
        if (!dup) (msgs[m.jobId] ??= []).push(m);
      }
    }
    for (const k of Object.keys(msgs)) msgs[k].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    Object.values(msgs).flat().forEach(m => syncedIds.current.add(m.id));
    setMessages(msgs);

    // avaliações (do síndico sobre o técnico) + as locais
    const remoteReviews = snap.avaliacoes.map(a => reviewFromRow(a, merged)).filter((r): r is Review => !!r);
    const localReviews = reviewsRef.current.filter(r => !r.id.startsWith('sb-') && (pending.current.reviews.includes(r.id) || r.authorRole === 'provider')
      && !remoteReviews.some(x => x.jobId === r.jobId && x.authorRole === r.authorRole));
    const allReviews = [...remoteReviews, ...localReviews];
    allReviews.forEach(r => syncedIds.current.add(r.id));
    setReviews(allReviews);

    // fila de verificação (admin vê todas; prestador, a dele)
    if (session.perfil.perfil !== 'sindico') {
      try {
        const vers = await remote.verificationsFromSnapshot(snap);
        const localOnly = verificationsRef.current.filter(v => !vers.some(x => x.id === v.id || x.providerId === v.providerId) && pending.current.verifications.includes(v.id));
        setVerifications([...vers, ...localOnly].sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()));
      } catch (e) {
        console.info('[Supabase] fila de verificação: mantendo a do navegador', e);
      }
    }
    setDataStatus({ mode: 'supabase', sessionUserId: session.uid, lastSync: new Date().toISOString() });
  };

  const refreshing = useRef(false);
  const refreshAgain = useRef(false);
  /** Relê tudo do banco (ao entrar, em mudanças do tempo real e periodicamente) */
  const refreshFromRemote = async () => {
    const session = sessionRef.current;
    if (!supabaseEnabled || !session) return;
    if (refreshing.current) { refreshAgain.current = true; return; }
    refreshing.current = true;
    try {
      const snap = await remote.loadSnapshot(session.perfil.perfil);
      if (sessionRef.current?.uid !== session.uid) return; // trocou de usuário no meio
      await applySnapshot(snap);
      offlineWarned.current = false;
    } catch (e) {
      goOffline(e);
    } finally {
      refreshing.current = false;
      if (refreshAgain.current) { refreshAgain.current = false; void refreshFromRemote(); }
    }
  };

  /** Usuário das telas a partir da sessão do Supabase (contas de demo mantêm foto, portfólio etc.) */
  const userFromSession = (s: remote.Session): AppUser => {
    const appId = appIdFrom(s.uid);
    if (s.perfil.perfil === 'admin') return { ...DEMO_ADMIN, id: appId, name: s.perfil.nome, email: s.perfil.email };
    const local = s.perfil.perfil === 'sindico'
      ? allContractorsRef.current.find(c => c.id === appId)
      : allProvidersRef.current.find(p => p.id === appId);
    return local ?? userFromPerfil(s.perfil, {}, knownUsers());
  };

  const startSession = (s: remote.Session, user?: AppUser) => {
    sessionRef.current = s;
    pushCtx.current = { session: s, remoteJobs: new Set(), remoteEvents: new Set(), remoteDisputes: new Set(), remoteLaudos: new Set() };
    removeKey(STORAGE_KEYS.OFFLINE_LOGIN);
    const u = user ?? userFromSession(s);
    currentUserRef.current = u;
    setCurrentUser(u);
    setDataStatus({ mode: 'supabase', sessionUserId: s.uid });
    void refreshFromRemote();
    return u;
  };

  // Ao abrir: confere a sessão salva do Supabase
  useEffect(() => {
    if (!supabaseEnabled) return;
    let alive = true;
    void (async () => {
      const s = await remote.currentSession();
      if (!alive) return;
      if (s === 'offline') {
        if (currentUserRef.current) goOffline();
        return;
      }
      if (s) {
        startSession(s, currentUserRef.current && uuidFrom(currentUserRef.current.id) === s.uid ? currentUserRef.current : undefined);
      } else if (currentUserRef.current && !localStorage.getItem(STORAGE_KEYS.OFFLINE_LOGIN)) {
        // sessão expirou/não existe: volta para o login
        setCurrentUser(null);
      }
    })();
    return () => { alive = false; };
  }, []);

  // Tempo real + conferência periódica (rede de segurança se o Realtime estiver desligado)
  useEffect(() => {
    if (!supabaseEnabled || !dataStatus.sessionUserId) return;
    let t: number | undefined;
    const debounced = () => { window.clearTimeout(t); t = window.setTimeout(() => void refreshFromRemote(), 400); };
    const unsubscribe = remote.subscribeChanges(debounced);
    const poll = window.setInterval(() => { if (document.visibilityState === 'visible') void refreshFromRemote(); }, 15000);
    const online = () => { offlineWarned.current = false; void refreshFromRemote(); flushPendingRef.current(); };
    window.addEventListener('online', online);
    return () => { unsubscribe(); window.clearInterval(poll); window.clearTimeout(t); window.removeEventListener('online', online); };
  }, [dataStatus.sessionUserId]);

  // Gravação dos pedidos (tudo que mudou desde o último envio/leitura)
  useEffect(() => {
    if (!remoteReady()) return;
    const ctx = pushCtx.current!;
    for (const job of jobs) {
      const sig = JSON.stringify(job);
      if (jobSigs.current.get(job.id) === sig) continue;
      const prev = prevJobs.current.get(job.id);
      jobSigs.current.set(job.id, sig);
      prevJobs.current.set(job.id, job);
      const isNew = !ctx.remoteJobs.has(job.id);
      void remote.pushJob(job, prev, ctx, { holdDispute: holdDispute.current.has(job.id) }).then(r => {
        handleResult(r);
        if (isNew && ctx.remoteJobs.has(job.id)) dropPending('jobs', job.id);
        else if (isNew) addPending('jobs', job.id);
      });
    }
  }, [jobs]);

  // Notificações novas criadas neste navegador
  useEffect(() => {
    if (!remoteReady()) return;
    for (const n of allNotifications) {
      if (n.id.startsWith('sb-') || syncedIds.current.has(n.id)) continue;
      syncedIds.current.add(n.id);
      void remote.pushNotification(n).then(({ result, dbId }) => {
        handleResult(result);
        if (result === 'ok' && dbId) {
          const newId = `sb-notif-${dbId}`;
          syncedIds.current.add(newId);
          setNotifications(prev => prev.map(x => (x.id === n.id ? { ...x, id: newId } : x)));
        } else addPending('notifs', n.id);
      });
    }
  }, [allNotifications]);

  // Mensagens novas criadas neste navegador
  useEffect(() => {
    if (!remoteReady()) return;
    for (const list of Object.values(messages)) {
      for (const m of list) {
        if (m.id.startsWith('sb-') || syncedIds.current.has(m.id)) continue;
        syncedIds.current.add(m.id);
        void remote.pushMessage(m, pushCtx.current!).then(({ result, dbId }) => {
          handleResult(result);
          if (result === 'ok' && dbId) {
            const newId = `sb-msg-${dbId}`;
            syncedIds.current.add(newId);
            setMessages(prev => ({ ...prev, [m.jobId]: (prev[m.jobId] ?? []).map(x => (x.id === m.id ? { ...x, id: newId } : x)) }));
          } else addPending('msgs', m.id);
        });
      }
    }
  }, [messages]);

  // Avaliações novas
  useEffect(() => {
    if (!remoteReady()) return;
    for (const r of reviews) {
      if (r.id.startsWith('sb-') || syncedIds.current.has(r.id)) continue;
      syncedIds.current.add(r.id);
      void remote.pushReview(r).then(res => { handleResult(res); if (res !== 'ok') addPending('reviews', r.id); });
    }
  }, [reviews]);

  /** Quando a conexão volta: reenvia o que ficou pendente por falta de rede */
  const flushPendingRef = useRef(() => {});
  flushPendingRef.current = () => {
    if (!remoteReady()) return;
    for (const id of pending.current.jobs) jobSigs.current.delete(id);
    pending.current.notifs.forEach(id => syncedIds.current.delete(id));
    pending.current.msgs.forEach(id => syncedIds.current.delete(id));
    setJobs(prev => [...prev]);
    setNotifications(prev => [...prev]);
    setMessages(prev => ({ ...prev }));
  };

  /** Auditoria: toda decisão do admin */
  const auditAdmin = (acao: string, entidade: string, entidadeId: string | null, detalhes: Record<string, unknown>) => {
    const s = sessionRef.current;
    if (!s || s.perfil.perfil !== 'admin' || !remoteReady()) return;
    void remote.audit(s, acao, entidade, entidadeId, detalhes).then(handleResult);
  };

  const currentRole: UserRole = currentUser?.role || 'contractor';

  // Cada usuário vê somente as próprias notificações
  const notifications = currentUser
    ? allNotifications.filter(n => n.userId === currentUser.id)
    : [];
  const unreadNotifsCount = notifications.filter(n => !n.read).length;

  // Login SÓ no navegador (VITE_USE_SUPABASE=false, ou servidor fora do ar):
  // 3 perfis de demonstração + contas criadas neste navegador (senha com hash)
  const localLogin = (identifier: string, password?: string, role?: UserRole): LoginResponse => {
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
    const match = checkLocalCredential(trimmedUser, cleanPwd);
    if (match === 'senha') {
      return { success: false, message: 'Senha incorreta. Verifique suas credenciais.' };
    }
    if (match) {
      const lowered = trimmedUser.toLowerCase();
      if (match.role === 'contractor') {
        const c = allContractors.find(u => u.id === match.userId || u.email.toLowerCase() === lowered) || allContractors[0];
        setCurrentUser(c);
        return { success: true, role: 'contractor' };
      }
      const p = allProviders.find(u => u.id === match.userId || u.email.toLowerCase() === lowered) || allProviders[0];
      setCurrentUser(p);
      return { success: true, role: 'provider' };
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

  const localDemoUser = (role: UserRole): AppUser =>
    role === 'admin' ? DEMO_ADMIN : role === 'contractor' ? allContractors[0] : allProviders[0];

  /** Entrou sem servidor: fica logado neste navegador até sair */
  const enterOffline = (user: AppUser) => {
    saveJSON(STORAGE_KEYS.OFFLINE_LOGIN, { userId: user.id, at: new Date().toISOString() });
    sessionRef.current = null;
    setCurrentUser(user);
    goOffline();
  };

  /** Apelidos antigos da demo → e-mail da conta no Supabase */
  const LOGIN_ALIASES: Record<string, UserRole> = {
    amorimz13: 'admin', 'marcelo.amorim': 'admin',
    'amorim@13': 'provider', 'rafael.nogueira': 'provider',
    'carlos.mendes': 'contractor', sindico: 'contractor', condominio: 'contractor',
  };

  /** Login: Supabase Auth (e-mail/senha). Sem servidor → cai no login do navegador. */
  const login = async (identifier: string, password?: string, role?: UserRole): Promise<LoginResponse> => {
    if (!supabaseEnabled) return localLogin(identifier, password, role);
    const id = identifier.trim().toLowerCase();
    const aliasRole = LOGIN_ALIASES[id];
    const email = aliasRole ? DEMO_ACCOUNTS[aliasRole].email : id;
    const res = await remote.signIn(email, (password ?? '').trim());
    if (res.status === 'ok') {
      const u = startSession(res.session);
      return { success: true, role: u.role };
    }
    if (res.status === 'offline') {
      const local = localLogin(identifier, password, role);
      if (local.success) { goOffline(); saveJSON(STORAGE_KEYS.OFFLINE_LOGIN, { at: new Date().toISOString() }); }
      return local;
    }
    // conta criada só neste navegador (ex.: cadastro feito sem conexão)
    const localAccount = checkLocalCredential(email, (password ?? '').trim());
    if (localAccount && localAccount !== 'senha') {
      const local = localLogin(identifier, password, role);
      if (local.success) saveJSON(STORAGE_KEYS.OFFLINE_LOGIN, { at: new Date().toISOString() });
      return local;
    }
    return { success: false, message: res.message };
  };

  /** Botões "Entrar como…": contas de demo do Supabase (sem servidor → perfil local) */
  const loginAsDemo = async (role: UserRole) => {
    if (!supabaseEnabled) { setCurrentUser(localDemoUser(role)); return; }
    const acc = DEMO_ACCOUNTS[role];
    const res = await remote.signIn(acc.email, acc.password);
    if (res.status === 'ok') { startSession(res.session, localDemoUser(role)); return; }
    if (res.status === 'credenciais') {
      console.warn('[Supabase] conta de demo não encontrada — rode "npm run seed". Entrando com o perfil local.');
    }
    enterOffline(localDemoUser(role));
  };

  /**
   * Demo: troca entre síndico e técnico DO MESMO pedido (o informado, ou o pedido em foco).
   * Sem pedido, usa as contas padrão da demonstração. Com Supabase, entra de verdade
   * como a outra parte (contas do seed), para as ações dela irem ao banco.
   */
  const switchDemoView = (role: 'contractor' | 'provider', jobId?: string) => {
    const job = jobsRef.current.find(j => j.id === (jobId ?? trackedJobIdRef.current));
    if (jobId) setTrackedJobId(jobId);
    const target: AppUser = role === 'provider'
      ? allProviders.find(p => p.id === job?.providerId) ?? allProviders[0]
      : allContractors.find(c => c.id === job?.contractorId) ?? allContractors[0];
    setCurrentUser(target);
    if (!supabaseEnabled || dataStatus.mode === 'offline') return;
    void remote.signIn(target.email, demoPasswordFor(target.id)).then(res => {
      if (res.status === 'ok' && currentUserRef.current?.id === target.id) startSession(res.session, target);
      else if (res.status === 'offline') goOffline();
      else if (res.status === 'credenciais') {
        // conta sem senha de demo (ex.: cadastro novo): a visão fica só neste navegador
        sessionRef.current = null;
        console.info(`[Supabase] "${target.name}" não tem conta de demo; visão local.`);
      }
    });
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
    if (pwd) saveLocalCredential(data.email, pwd, 'contractor', newUser.id);
    if (supabaseEnabled && pwd) void syncNewAccount(newUser, pwd);
  };

  /** Troca o id local de uma conta nova pelo uuid do Supabase Auth em todo o estado */
  const rekeyUser = (oldId: string, newId: string) => {
    if (oldId === newId) return;
    registerAppIds([]);
    setAllContractors(prev => prev.map(c => (c.id === oldId ? { ...c, id: newId } : c)));
    setAllProviders(prev => prev.map(p => (p.id === oldId ? { ...p, id: newId } : p)));
    setVerifications(prev => prev.map(v => (v.providerId === oldId ? { ...v, providerId: newId } : v)));
    setNotifications(prev => prev.map(n => (n.userId === oldId ? { ...n, userId: newId } : n)));
    setCurrentUser(cu => (cu && cu.id === oldId ? { ...cu, id: newId } as AppUser : cu));
    if (currentUserRef.current?.id === oldId) currentUserRef.current = { ...currentUserRef.current, id: newId } as AppUser;
    rekeyLocalCredential(oldId, newId);
  };

  /**
   * Conta nova → Supabase Auth em segundo plano. Com sessão (confirmação de e-mail
   * desligada no Supabase), grava perfil/condomínio ou perfil/prestador/verificação +
   * arquivos. Sem sessão ou sem conexão, a conta segue funcionando neste navegador.
   */
  const syncNewAccount = async (user: ContractorUser | ProviderUser, pwd: string, verification?: ProviderVerification) => {
    const res = await remote.signUp(user.email, pwd, { nome: user.name, perfil: user.role === 'provider' ? 'prestador' : 'sindico' });
    if (res.status === 'offline') { goOffline(); return; }
    if (res.status === 'erro') {
      toast.info('Conta salva neste navegador', { description: `${res.message} Ela funciona normalmente aqui.` });
      return;
    }
    if (!res.session) {
      toast.info('Conta criada', { description: 'O servidor pediu confirmação de e-mail; até lá ela funciona neste navegador.' });
      return;
    }
    const s = await remote.currentSession();
    if (!s || s === 'offline') {
      // perfil ainda não existe: cria e entra
      const r = user.role === 'provider' && verification
        ? await remote.pushProviderApplication(res.uid, user as ProviderUser, verification)
        : await remote.createContractorRecords(res.uid, user as ContractorUser);
      handleResult(r);
      rekeyUser(user.id, res.uid);
      if (verification) dropPending('verifications', verification.id);
      const again = await remote.currentSession();
      if (again && again !== 'offline') startSession(again, { ...user, id: res.uid } as AppUser);
      // avisa o admin (a notificação local já existe; esta vai para o banco)
      if (user.role === 'provider') {
        void remote.pushNotification({
          id: uid('notif'), userId: DEMO_ADMIN.id, title: 'Novo cadastro para verificação',
          message: `${user.name} enviou o cadastro de prestador.`, type: 'info', read: false, createdAt: new Date().toISOString(),
        });
      }
      return;
    }
    rekeyUser(user.id, res.uid);
    startSession(s, { ...user, id: res.uid } as AppUser);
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
    if (pwd) saveLocalCredential(data.email, pwd, 'provider', newProvider.id);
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
    saveLocalCredential(provider.email, password, 'provider', providerId);
    notify(ADMIN_ID, 'Novo cadastro para verificação', `${provider.name} enviou o cadastro de prestador.`, 'info');
    notify(providerId, 'Cadastro enviado', 'Recebemos seus documentos. A análise leva até 2 dias úteis.', 'success');
    setCurrentUser(provider);
    if (supabaseEnabled) {
      addPending('verifications', verificationId);
      void syncNewAccount(provider, password, verification);
    }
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
    const s = sessionRef.current;
    const me = allProviders.find(p => p.id === v.providerId);
    if (remoteReady() && s && me && s.uid === uuidFrom(v.providerId)) {
      const next: ProviderVerification = {
        ...v, application: a, status: 'pendente', updatedAt: now,
        audit: [...v.audit, { at: now, by: a.personal.fullName, action: 'reenviado', note: v.decision?.items?.join(', ') }],
      };
      void remote.pushProviderApplication(s.uid, { ...me, ...providerFieldsFrom(a), verificationStatus: 'pendente' }, next).then(handleResult);
    }
  };

  /** Admin: grava a análise do cadastro no banco (+ auditoria quando é decisão) */
  const pushReview = (next: ProviderVerification, acao?: string, detalhes: Record<string, unknown> = {}) => {
    if (!remoteReady() || currentUserRef.current?.role !== 'admin') return;
    void remote.pushVerificationReview(next, currentUserRef.current.id).then(handleResult);
    if (acao) auditAdmin(acao, 'verificacoes', verificationIdOf(next.id), { prestador: next.application.personal.fullName, ...detalhes });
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
    const next: ProviderVerification = { ...v, status: 'em_analise', updatedAt: now, audit: [...v.audit, { at: now, by: analystName(), action: 'analise_iniciada' }] };
    setVerifications(prev => prev.map(x => (x.id !== id ? x : next)));
    setProviderStatus(v.providerId, 'em_analise');
    notify(v.providerId, 'Cadastro em análise', 'Um analista começou a revisar seus documentos.', 'info');
    pushReview(next, 'iniciar_analise_cadastro');
  };

  const checklistTimer = useRef<number | undefined>(undefined);
  const updateVerificationChecklist = (id: string, checklist: ProviderVerification['checklist']) => {
    setVerifications(prev => prev.map(x => (x.id === id ? { ...x, checklist } : x)));
    // várias marcações seguidas viram uma gravação só
    window.clearTimeout(checklistTimer.current);
    checklistTimer.current = window.setTimeout(() => {
      const v = verificationsRef.current.find(x => x.id === id);
      if (v) pushReview({ ...v, checklist });
    }, 600);
  };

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
    const decided: ProviderVerification = {
      ...v, status: decision, updatedAt: now, decision: payload,
      audit: [...v.audit, { at: now, by: analystName(), action, note }],
    };
    setVerifications(prev => prev.map(x => (x.id !== id ? x : decided)));
    pushReview(decided, decision === 'aprovado' ? 'aprovar_cadastro' : decision === 'reprovado' ? 'reprovar_cadastro' : 'solicitar_ajuste_cadastro', {
      decisao: decision, justificativa: note, checklist: v.checklist,
    });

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
    // senha em texto da versão antiga, pendências de sincronização e sessão do Supabase
    ['indispense_credentials_v4', PENDING_KEY, 'indispense_sb_auth'].forEach(removeKey);
    // os dados iniciais são recriados no reload, com datas relativas a hoje
    // zera também as transações do gateway (keepalive: a requisição sobrevive ao reload)
    void payClient.resetLedger();
    // desloga do Supabase antes de recarregar (no banco, os dados de demo voltam com "npm run seed")
    const done = () => window.location.reload();
    if (supabaseEnabled) void Promise.race([remote.signOut(), new Promise(r => setTimeout(r, 1500))]).then(done);
    else done();
  };

  const logout = () => {
    sessionRef.current = null;
    pushCtx.current = null;
    removeKey(STORAGE_KEYS.OFFLINE_LOGIN);
    setCurrentUser(null);
    setDataStatus({ mode: supabaseEnabled ? 'supabase' : 'local' });
    if (supabaseEnabled) void remote.signOut();
  };

  const switchRole = () => {
    const next: UserRole = currentRole === 'admin' ? 'contractor' : currentRole === 'contractor' ? 'provider' : 'admin';
    if (supabaseEnabled && dataStatus.mode !== 'offline') { void loginAsDemo(next); return; }
    setCurrentUser(localDemoUser(next));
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
  const openDispute = (jobId: string, input: { reason: string; description: string; photo?: string; photoFile?: File }) => {
    const job = findJob(jobId);
    if (!job || job.escrowPayment.status !== 'retido_escrow') return;
    const { photoFile, ...data } = input;
    const now = new Date().toISOString();
    // a foto vai para o Storage; a contestação só é gravada no banco depois, já com o caminho dela
    const s = sessionRef.current;
    if (photoFile && remoteReady() && s) {
      holdDispute.current.add(jobId);
      void remote.uploadJobFiles(s.uid, jobId, [{ name: `contestacao-${photoFile.name}`, source: photoFile }])
        .then(([path]) => {
          holdDispute.current.delete(jobId);
          setJobs(prev => prev.map(j => (j.id === jobId && j.dispute ? { ...j, dispute: { ...j.dispute, photo: path ?? j.dispute.photo } } : j)));
          if (!path) { jobSigs.current.delete(jobId); setJobs(prev => [...prev]); }
        })
        .catch(e => { holdDispute.current.delete(jobId); jobSigs.current.delete(jobId); setJobs(prev => [...prev]); goOffline(e); });
    }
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
    auditAdmin('mediar_contestacao', 'contestacoes', disputeIdOf(jobId), {
      pedido: jobId, decisao: outcome, valor_total: p.amount, valor_reembolso: refundAmount, justificativa: justification,
    });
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

  const submitJobCompletion = (jobId: string, notes: string, proofFiles?: string[], files?: File[]) => {
    const now = new Date();
    const deadline = new Date(now.getTime() + APPROVAL_WINDOW_MS).toISOString();
    // laudo e fotos → Storage (bucket "laudos"); no banco fica só o caminho
    const s = sessionRef.current;
    if (remoteReady() && s) {
      const names = proofFiles?.length ? proofFiles : ['Laudo_do_servico.pdf', 'Foto_do_servico.jpg'];
      const sources = names.map(name => ({ name, source: files?.find(f => f.name === name) ?? placeholderDataUrl(name) }));
      void remote.uploadJobFiles(s.uid, jobId, sources)
        .then(paths => {
          if (paths.length) setJobs(prev => prev.map(j => (j.id === jobId ? { ...j, completionProofPhotos: paths } : j)));
        })
        .catch(goOffline);
    }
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
    // liberação feita pelo admin (aba Pagamentos) entra na auditoria
    if (!automatic && currentUserRef.current?.role === 'admin') {
      auditAdmin('liberar_pagamento', 'pagamentos', remote.paymentUuid(jobId), {
        pedido: jobId, valor_total: job.escrowPayment.amount, valor_prestador: job.escrowPayment.providerNet,
      });
    }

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

  /** notificação lida também no banco (as que vieram de lá têm id "sb-notif-<n>") */
  const markReadRemote = (ids: string[]) => {
    if (!remoteReady()) return;
    const dbIds = ids.map(id => Number(id.match(/^sb-notif-(\d+)$/)?.[1])).filter(n => n > 0);
    if (dbIds.length) void remote.markNotificationsRead(dbIds).then(handleResult);
  };

  const markNotificationAsRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    markReadRemote([id]);
  };

  const clearAllNotifications = () => {
    // Marca como lidas só as notificações do usuário atual
    setNotifications(prev => prev.map(n => (currentUser && n.userId === currentUser.id ? { ...n, read: true } : n)));
    markReadRemote(allNotifications.filter(n => currentUser && n.userId === currentUser.id && !n.read).map(n => n.id));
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
        dataStatus,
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

// ---------------------------------------------------------------------------
// Implementação Supabase da camada de dados.
//
// As telas continuam falando só com o AppContext. Aqui ficam:
//   • login/sessão (Supabase Auth)
//   • leitura de tudo que o RLS deixa o usuário ver (snapshot)
//   • gravação "write-through" das mudanças (pedido, pagamento, laudo,
//     contestação, mensagens, notificações, avaliações, verificações)
//   • arquivos no Storage e Realtime
//
// Regra de ouro: NADA aqui pode derrubar a demo. Erro de rede → o app segue
// no navegador (modo offline). Permissão negada pelo RLS → aquele dado fica
// só neste navegador (sem alarme), e o resto continua sincronizando.
// ---------------------------------------------------------------------------
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { ChatMessage, ContractJob, NotificationItem, ProviderVerification, Review, VerificationFile } from '../types';
import {
  avaliacaoRow, certificadoRows, contestacaoRow, eventKey, eventoRows, laudoRow, mensagemRow, notificacaoRow,
  pagamentoRow, pedidoRow, perfilRow, prestadorRow, referenciaRows, verificacaoRow, condominioRow,
  fromDbStatusVerificacao, type DbPerfil, type PerfilRow, type RemoteSnapshot, type StoredFile, type VerificacaoRow,
} from './mappers';
import { appIdFrom, paymentIdOf, uuidFrom } from './ids';
import { fileUrl, signedUrls, uploadFile, type Bucket } from './storageFiles';
import type { ContractorUser, ProviderUser, ProviderApplication } from '../types';

export type WriteResult = 'ok' | 'negado' | 'offline';

const sb = () => supabase!;

// ------------------------------------------------------------ erros ----------
type ErrLike = { message?: string; code?: string; status?: number } | null | undefined;
const isNetworkError = (e: ErrLike | unknown) => {
  const msg = String((e as ErrLike)?.message ?? e ?? '');
  return /Failed to fetch|NetworkError|Load failed|fetch failed|network|timeout|ECONN|ENOTFOUND|503|502|504/i.test(msg);
};
const classify = (e: ErrLike): WriteResult => (!e ? 'ok' : isNetworkError(e) ? 'offline' : 'negado');

/** Recusa do RLS (sem permissão) — diferente de dado inválido, como conta que só existe no navegador */
const isRlsDenial = (e: ErrLike) =>
  e?.code === '42501' || /row-level security|permission denied|nenhuma linha liberada/i.test(e?.message ?? '');

/** Não repete, nesta sessão, uma escrita que o RLS já recusou (evita barulho no console) */
const denied = new Set<string>();
const once = (key: string, e: ErrLike) => {
  if (!isRlsDenial(e)) {
    console.info(`[Supabase] ${key}: mantido só neste navegador (${e?.message ?? 'erro'})`);
    return;
  }
  if (denied.has(key)) return;
  denied.add(key);
  console.info(`[Supabase] ${key}: mantido só neste navegador (sem permissão no banco)`);
};
export const resetDeniedMemo = () => denied.clear();

const run = async (key: string, op: () => PromiseLike<{ error: ErrLike }>): Promise<WriteResult> => {
  if (denied.has(key)) return 'negado';
  try {
    const { error } = await op();
    const r = classify(error);
    if (r === 'negado') once(key, error);
    return r;
  } catch (e) {
    return isNetworkError(e) ? 'offline' : 'negado';
  }
};

/** update que o RLS bloqueia volta "0 linhas" sem erro — aqui isso conta como negado */
const runUpdate = async (key: string, op: () => PromiseLike<{ error: ErrLike; data: unknown[] | null }>): Promise<WriteResult> => {
  if (denied.has(key)) return 'negado';
  try {
    const { error, data } = await op();
    if (error) { const r = classify(error); if (r === 'negado') once(key, error); return r; }
    if (!data || data.length === 0) { once(key, { message: 'nenhuma linha liberada pelo RLS' }); return 'negado'; }
    return 'ok';
  } catch (e) {
    return isNetworkError(e) ? 'offline' : 'negado';
  }
};

const worst = (...rs: WriteResult[]): WriteResult => (rs.includes('offline') ? 'offline' : rs.includes('negado') ? 'negado' : 'ok');

// ------------------------------------------------------------ sessão ---------
export interface Session { uid: string; perfil: PerfilRow }

export type SignInResult =
  | { status: 'ok'; session: Session }
  | { status: 'credenciais'; message: string }
  | { status: 'offline' };

const loadPerfil = async (uid: string): Promise<PerfilRow | null> => {
  const { data, error } = await sb().from('perfis').select('*').eq('id', uid).maybeSingle();
  if (error) throw error;
  return (data as PerfilRow | null) ?? null;
};

export const signIn = async (email: string, password: string): Promise<SignInResult> => {
  try {
    const { data, error } = await sb().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) {
      if (isNetworkError(error) || error.status === 0 || (error.status ?? 0) >= 500) return { status: 'offline' };
      return { status: 'credenciais', message: 'E-mail ou senha incorretos.' };
    }
    const perfil = await loadPerfil(data.user.id);
    if (!perfil) return { status: 'credenciais', message: 'Conta sem perfil no sistema. Fale com o administrador.' };
    resetDeniedMemo();
    return { status: 'ok', session: { uid: data.user.id, perfil } };
  } catch (e) {
    return isNetworkError(e) ? { status: 'offline' } : { status: 'credenciais', message: 'Não foi possível entrar.' };
  }
};

/** Sessão salva neste navegador (sem rede: lê o armazenamento local do Supabase) */
export const currentSession = async (): Promise<Session | null | 'offline'> => {
  try {
    const { data } = await sb().auth.getSession();
    const uid = data.session?.user.id;
    if (!uid) return null;
    const perfil = await loadPerfil(uid);
    return perfil ? { uid, perfil } : null;
  } catch (e) {
    return isNetworkError(e) ? 'offline' : null;
  }
};

export const signOut = async () => {
  try { await sb().auth.signOut(); } catch { /* sem rede: a sessão local some mesmo assim */ }
  try { localStorage.removeItem('indispense_sb_auth'); } catch { /* ignora */ }
};

export type SignUpResult =
  | { status: 'ok'; uid: string; session: boolean }
  | { status: 'erro'; message: string }
  | { status: 'offline' };

export const signUp = async (email: string, password: string, meta: { nome: string; perfil: DbPerfil }): Promise<SignUpResult> => {
  try {
    const { data, error } = await sb().auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { ...meta, origem: 'indispense-app' } },
    });
    if (error) {
      if (isNetworkError(error)) return { status: 'offline' };
      const msg = /registered|already/i.test(error.message) ? 'Este e-mail já tem conta.'
        : /invalid/i.test(error.message) ? 'O servidor recusou este e-mail.'
          : /password/i.test(error.message) ? 'Senha fraca para o servidor.'
            : error.message;
      return { status: 'erro', message: msg };
    }
    if (!data.user) return { status: 'erro', message: 'Cadastro não concluído.' };
    return { status: 'ok', uid: data.user.id, session: !!data.session };
  } catch (e) {
    return isNetworkError(e) ? { status: 'offline' } : { status: 'erro', message: 'Cadastro não concluído.' };
  }
};

// ------------------------------------------------------------ leitura --------
const empty = (): RemoteSnapshot => ({
  perfis: [], condominios: [], prestadores: [], servicos: [], pedidos: [], pagamentos: [], eventos: [], contestacoes: [],
  laudos: [], avaliacoes: [], mensagens: [], notificacoes: [], verificacoes: [], certificados: [], referencias: [],
});

/**
 * Tudo que o RLS deixa este usuário ver. Síndico lê os pagamentos pela view
 * pagamentos_sindico (sem a taxa). Falha de rede → lança erro (o app entra em modo offline).
 */
export const loadSnapshot = async (perfil: DbPerfil): Promise<RemoteSnapshot> => {
  const tables: Array<[keyof RemoteSnapshot, string]> = [
    ['perfis', 'perfis'], ['condominios', 'condominios'], ['prestadores', 'prestadores'], ['servicos', 'servicos'],
    ['pedidos', 'pedidos'], ['pagamentos', perfil === 'sindico' ? 'pagamentos_sindico' : 'pagamentos'],
    ['eventos', 'eventos_pagamento'], ['contestacoes', 'contestacoes'], ['laudos', 'laudos'], ['avaliacoes', 'avaliacoes'],
    ['mensagens', 'mensagens'], ['notificacoes', 'notificacoes'],
    ...(perfil !== 'sindico' ? [['verificacoes', 'verificacoes'], ['certificados', 'certificados'], ['referencias', 'referencias']] as Array<[keyof RemoteSnapshot, string]> : []),
  ];
  const snap = empty();
  const results = await Promise.all(tables.map(async ([k, t]) => {
    const q = sb().from(t).select('*');
    const { data, error } = await (t === 'mensagens' || t === 'notificacoes' || t === 'eventos_pagamento'
      ? q.order('criado_em', { ascending: true }).limit(1000)
      : q.limit(1000));
    return { k, data, error };
  }));
  for (const { k, data, error } of results) {
    if (error) {
      if (isNetworkError(error)) throw error;
      continue; // tabela negada pelo RLS: segue sem ela
    }
    (snap[k] as unknown[]) = data ?? [];
  }
  return snap;
};

/** Monta os cadastros da fila de verificação (admin) ou o próprio (prestador), com links assinados */
export const verificationsFromSnapshot = async (snap: RemoteSnapshot): Promise<ProviderVerification[]> => {
  if (!snap.verificacoes.length) return [];
  const paths = (v: VerificacaoRow) => {
    const f = v.checklist.formulario;
    const all: Array<StoredFile | undefined> = [
      f?.document.front, f?.document.back, f?.biometrics.selfie, f?.compliance.addressProof, f?.compliance.criminalRecord,
      ...(f?.experience.certificates.map(c => c.file) ?? []),
    ];
    return all.filter((x): x is StoredFile => !!x?.path && x.bucket !== 'portfolio').map(x => x.path!);
  };
  const signed = await signedUrls(sb(), 'documentos', snap.verificacoes.flatMap(paths)).catch(() => new Map<string, string>());
  const toFile = (s?: StoredFile): VerificationFile | undefined => {
    if (!s) return undefined;
    const url = s.path ? (s.bucket === 'portfolio' ? sb().storage.from('portfolio').getPublicUrl(s.path).data.publicUrl : signed.get(s.path)) : undefined;
    return { name: s.name, kind: s.kind, ...(url ? { dataUrl: url } : {}) };
  };

  return snap.verificacoes.map(row => {
    const ck = row.checklist ?? { identity: false, documents: false, certificates: false, background: false };
    const f = ck.formulario;
    const providerId = appIdFrom(row.prestador_id);
    const perfil = snap.perfis.find(p => p.id === row.prestador_id);
    const prest = snap.prestadores.find(p => p.id === row.prestador_id);
    const application: ProviderApplication = f
      ? {
          ...f,
          document: { ...f.document, front: toFile(f.document.front), back: toFile(f.document.back) },
          biometrics: { ...f.biometrics, selfie: toFile(f.biometrics.selfie) },
          experience: {
            ...f.experience,
            certificates: f.experience.certificates.map(c => ({ ...c, file: toFile(c.file) })),
            portfolio: f.experience.portfolio.map(p => toFile(p)!).filter(Boolean),
          },
          compliance: { ...f.compliance, addressProof: toFile(f.compliance.addressProof), criminalRecord: toFile(f.compliance.criminalRecord) },
        }
      : {
          // cadastro feito fora do app: monta o mínimo com as colunas da tabela
          personal: { fullName: perfil?.nome ?? 'Prestador', cpf: prest?.cpf ?? '', birthDate: prest?.data_nascimento ?? '', phone: perfil?.celular ?? '', phoneVerified: false, email: perfil?.email ?? '' },
          business: { kind: prest?.cnpj ? 'empresa' : 'mei', cnpj: prest?.cnpj ?? '', companyName: prest?.nome_exibicao ?? '', specialties: [], cities: (prest?.cidades ?? []).join(', '), radiusKm: prest?.raio_km ?? 20, yearsExperience: prest?.anos_experiencia ?? 0 },
          document: { type: (row.documento_tipo as 'rg' | 'cnh') ?? 'rg', legibility: 'pendente' },
          biometrics: { consent: row.consentimento_lgpd, liveness: row.prova_de_vida_ok ? 'aprovada' : 'nao_realizada', similarity: row.similaridade_facial ?? undefined },
          experience: { certificates: [], portfolio: [], references: [] },
          compliance: { payout: { kind: 'pix', pixKey: prest?.chave_pix ?? '', bank: '', agency: '', account: '' } },
          termsAccepted: true,
        };
    const status = ck.status_app && fromDbStatusVerificacao(row.status) === ck.status_app ? ck.status_app : fromDbStatusVerificacao(row.status);
    return {
      id: ck.id_app ?? `ver-${row.id.slice(0, 6)}`,
      providerId,
      status,
      submittedAt: row.enviado_em,
      updatedAt: row.analisado_em ?? row.enviado_em,
      application,
      checklist: { identity: !!ck.identity, documents: !!ck.documents, certificates: !!ck.certificates, background: !!ck.background },
      ...(ck.decisao ? { decision: ck.decisao } : {}),
      audit: ck.trilha ?? [{ at: row.enviado_em, by: application.personal.fullName, action: 'enviado' }],
    };
  });
};

// ------------------------------------------------------------ escrita --------
export interface PushContext {
  session: Session;
  /** ids de pedidos que já existem no banco (insert × update) */
  remoteJobs: Set<string>;
  /** eventos de pagamento já gravados (chave pagamento|tipo|instante) */
  remoteEvents: Set<string>;
  /** pedidos com contestação/laudo já no banco */
  remoteDisputes: Set<string>;
  remoteLaudos: Set<string>;
}

/** Grava as mudanças de um pedido conforme o papel de quem está logado */
export const pushJob = async (job: ContractJob, prev: ContractJob | undefined, ctx: PushContext, extra: { holdDispute?: boolean } = {}): Promise<WriteResult> => {
  const role = ctx.session.perfil.perfil;
  const row = pedidoRow(job);
  const results: WriteResult[] = [];

  // pedido
  if (!ctx.remoteJobs.has(job.id)) {
    if (role === 'sindico' || role === 'admin') {
      const r = await run('pedidos.insert', () => sb().from('pedidos').upsert(row));
      if (r === 'ok') ctx.remoteJobs.add(job.id);
      results.push(r);
    }
  } else if (!prev || pedidoRow(prev).status !== row.status || prev.updatedAt !== job.updatedAt || prev.agreedPrice !== job.agreedPrice || prev.scheduledDate !== job.scheduledDate) {
    const patch = role === 'prestador'
      ? { status: row.status, atualizado_em: row.atualizado_em }
      : { status: row.status, agendado_para: row.agendado_para, periodo: row.periodo, valor: row.valor, atualizado_em: row.atualizado_em };
    results.push(await runUpdate(`pedidos.update.${role}`, () => sb().from('pedidos').update(patch).eq('id', row.id).select('id')));
  }

  // pagamento (síndico paga/aprova; admin decide)
  if (role !== 'prestador' && ctx.remoteJobs.has(job.id)) {
    const p = pagamentoRow(job);
    const prevP = prev ? pagamentoRow(prev) : undefined;
    if (!prevP || JSON.stringify(prevP) !== JSON.stringify(p)) {
      const { taxa_percentual: _t, ...pay } = p;
      void _t;
      results.push(await run(`pagamentos.${role}`, () => sb().from('pagamentos').upsert(pay)));
    }
  }

  // linha do tempo do dinheiro (só os eventos novos)
  if (ctx.remoteJobs.has(job.id)) {
    const fresh = eventoRows(job).filter(e => !ctx.remoteEvents.has(eventKey(e.pagamento_id, e.tipo, e.criado_em)));
    if (fresh.length) {
      const r = await run(`eventos.${role}`, () => sb().from('eventos_pagamento').insert(fresh));
      if (r === 'ok') fresh.forEach(e => ctx.remoteEvents.add(eventKey(e.pagamento_id, e.tipo, e.criado_em)));
      results.push(r);
    }
  }

  // contestação: síndico abre; admin decide
  const disp = contestacaoRow(job, role === 'admin' ? appIdFrom(ctx.session.uid) : undefined);
  if (disp && !extra.holdDispute) {
    if (!ctx.remoteDisputes.has(job.id) && role === 'sindico') {
      const r = await run('contestacoes.insert', () => sb().from('contestacoes').insert(disp));
      if (r === 'ok') ctx.remoteDisputes.add(job.id);
      results.push(r);
    } else if (role === 'admin' && disp.decisao && prev?.dispute && !prev.dispute.resolution) {
      results.push(await runUpdate('contestacoes.decisao', () => sb().from('contestacoes').update({
        decisao: disp.decisao, valor_reembolso: disp.valor_reembolso, justificativa: disp.justificativa,
        decidido_por: ctx.session.uid, decidido_em: disp.decidido_em,
      }).eq('pedido_id', disp.pedido_id).select('id')));
    }
  }

  // laudo: prestador envia
  const laudo = laudoRow(job);
  const prevLaudo = prev ? laudoRow(prev) : null;
  if (laudo && role === 'prestador' && (!ctx.remoteLaudos.has(job.id) || JSON.stringify(laudo.arquivos) !== JSON.stringify(prevLaudo?.arquivos) || laudo.descricao !== prevLaudo?.descricao)) {
    const r = await run('laudos.upsert', () => sb().from('laudos').upsert(laudo));
    if (r === 'ok') ctx.remoteLaudos.add(job.id);
    results.push(r);
  }

  return worst(...results);
};

export const pushMessage = async (m: ChatMessage, ctx: PushContext): Promise<{ result: WriteResult; dbId?: number }> => {
  const row = mensagemRow(m);
  if (row.autor_id !== ctx.session.uid && ctx.session.perfil.perfil !== 'admin') return { result: 'negado' };
  try {
    const { data, error } = await sb().from('mensagens').insert(row).select('id').single();
    const r = classify(error);
    if (r === 'negado') once('mensagens.insert', error);
    return { result: r, dbId: (data as { id: number } | null)?.id };
  } catch (e) {
    return { result: isNetworkError(e) ? 'offline' : 'negado' };
  }
};

export const pushNotification = async (n: NotificationItem): Promise<{ result: WriteResult; dbId?: number }> => {
  if (denied.has('notificacoes.insert')) return { result: 'negado' };
  try {
    const { data, error } = await sb().from('notificacoes').insert(notificacaoRow(n)).select('id').single();
    const r = classify(error);
    if (r === 'negado') once('notificacoes.insert', error);
    return { result: r, dbId: (data as { id: number } | null)?.id };
  } catch (e) {
    return { result: isNetworkError(e) ? 'offline' : 'negado' };
  }
};

export const markNotificationsRead = async (dbIds: number[]) => {
  if (!dbIds.length) return 'ok' as WriteResult;
  return runUpdate('notificacoes.lida', () => sb().from('notificacoes').update({ lida: true }).in('id', dbIds).select('id'));
};

export const pushReview = async (r: Review): Promise<WriteResult> => {
  const row = avaliacaoRow(r);
  if (!row) return 'negado';
  return run('avaliacoes.insert', () => sb().from('avaliacoes').upsert(row));
};

export const audit = async (session: Session, acao: string, entidade: string, entidadeId: string | null, detalhes: Record<string, unknown>) =>
  run('auditoria.insert', () => sb().from('auditoria').insert({
    usuario_id: session.uid, acao, entidade, entidade_id: entidadeId, detalhes,
  }));

// ------------------------------------------------- cadastros (signUp) --------
export const createContractorRecords = async (uid: string, u: ContractorUser): Promise<WriteResult> => {
  const asDb = { ...u, id: uid };
  const r1 = await run('perfis.insert', () => sb().from('perfis').upsert(perfilRow(asDb)));
  const r2 = await run('condominios.insert', () => sb().from('condominios').upsert(condominioRow(asDb)));
  return worst(r1, r2);
};

/** Sobe os arquivos do cadastro do prestador para o Storage e devolve os caminhos por slot */
export const uploadApplicationFiles = async (uid: string, a: ProviderApplication) => {
  const files: Record<string, StoredFile | undefined> = {};
  const put = async (slot: string, f: VerificationFile | undefined, bucket: Bucket, folder: string) => {
    if (!f?.dataUrl || !f.dataUrl.startsWith('data:')) return;
    try {
      const path = await uploadFile(sb(), bucket, uid, folder, `${slot.replace(/:/g, '-')}-${f.name}`, f.dataUrl);
      files[slot] = { name: f.name, kind: f.kind, bucket, path };
    } catch (e) {
      console.info(`[Supabase] arquivo "${f.name}" ficou só neste navegador`, e);
    }
  };
  await Promise.all([
    put('front', a.document.front, 'documentos', 'verificacao'),
    put('back', a.document.back, 'documentos', 'verificacao'),
    put('selfie', a.biometrics.selfie, 'documentos', 'verificacao'),
    put('addressProof', a.compliance.addressProof, 'documentos', 'verificacao'),
    put('criminalRecord', a.compliance.criminalRecord, 'documentos', 'verificacao'),
    ...a.experience.certificates.map(c => put(`cert:${c.id}`, c.file, 'documentos', 'certificados')),
    ...a.experience.portfolio.map((p, i) => put(`portfolio:${i}`, p, 'portfolio', 'portfolio')),
  ]);
  return files;
};

export const pushProviderApplication = async (uid: string, provider: ProviderUser, v: ProviderVerification): Promise<WriteResult> => {
  const asDbProvider = { ...provider, id: uid };
  const asDbVer = { ...v, providerId: uid };
  const files = await uploadApplicationFiles(uid, v.application);
  const r1 = await run('perfis.insert', () => sb().from('perfis').upsert(perfilRow(asDbProvider)));
  const r2 = await run('prestadores.insert', () => sb().from('prestadores').upsert(prestadorRow(asDbProvider, v.application)));
  const r3 = await run('verificacoes.insert', () => sb().from('verificacoes').upsert(verificacaoRow(asDbVer, files)));
  const certs = certificadoRows(asDbVer, files);
  const refs = referenciaRows(asDbVer);
  const r4 = certs.length ? await run('certificados.insert', () => sb().from('certificados').upsert(certs)) : 'ok';
  const r5 = refs.length ? await run('referencias.insert', () => sb().from('referencias').upsert(refs)) : 'ok';
  return worst(r1, r2, r3, r4, r5);
};

/** Admin: status/checklist/decisão do cadastro (+ status do prestador) */
export const pushVerificationReview = async (v: ProviderVerification, analystAppId: string): Promise<WriteResult> => {
  const row = verificacaoRow(v, {}, analystAppId);
  // não sobrescreve os caminhos dos arquivos (vazios aqui): atualiza só o que a análise muda
  const { data: current } = await sb().from('verificacoes').select('checklist').eq('prestador_id', row.prestador_id).maybeSingle();
  const checklist = { ...((current as { checklist?: object } | null)?.checklist ?? {}), ...v.checklist, trilha: v.audit, decisao: v.decision, status_app: v.status };
  const r1 = await runUpdate('verificacoes.update', () => sb().from('verificacoes').update({
    status: row.status, checklist, analisado_por: row.analisado_por, analisado_em: row.analisado_em, motivo_decisao: row.motivo_decisao,
  }).eq('prestador_id', row.prestador_id).select('id'));
  const r2 = await runUpdate('prestadores.status', () => sb().from('prestadores').update({ status_verificacao: row.status }).eq('id', row.prestador_id).select('id'));
  return worst(r1, r2);
};

// ------------------------------------------------------------ arquivos -------
export const uploadJobFiles = async (uid: string, jobId: string, files: Array<{ name: string; source: string | Blob }>, bucket: Bucket = 'laudos', folder?: string) => {
  const out: string[] = [];
  for (const f of files) {
    try {
      out.push(await uploadFile(sb(), bucket, uid, folder ?? jobId, f.name, f.source));
    } catch (e) {
      if (isNetworkError(e)) throw e;
      console.info(`[Supabase] anexo "${f.name}" ficou só neste navegador`, e);
    }
  }
  return out;
};

/** Caminho do Storage? ("<uuid>/<pasta>/<arquivo>") */
export const isStoragePath = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/.+/i.test(s);

export const openStoredFile = async (path: string, bucket: Bucket = 'laudos') => {
  if (!supabase) return undefined;
  return fileUrl(sb(), bucket, path, 600);
};

// ------------------------------------------------------------ tempo real -----
/**
 * Avisa quando algo muda em pedidos, pagamentos, contestações ou notificações.
 * O RLS também vale aqui: cada um só recebe o que pode ver.
 */
export const subscribeChanges = (onChange: (table: string) => void): (() => void) => {
  let channel: RealtimeChannel | null = null;
  try {
    channel = sb().channel(`indispense-${Math.random().toString(36).slice(2, 8)}`);
    for (const table of ['pedidos', 'pagamentos', 'contestacoes', 'notificacoes', 'laudos', 'mensagens']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => onChange(table));
    }
    channel.subscribe();
  } catch (e) {
    console.info('[Supabase] tempo real indisponível; usando atualização periódica', e);
  }
  return () => { if (channel) void sb().removeChannel(channel); };
};

/** id do pagamento no banco (para a tela de detalhe) */
export const paymentUuid = (jobId: string) => paymentIdOf(jobId);
export const userUuid = (appId: string) => uuidFrom(appId);

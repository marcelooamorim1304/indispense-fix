// ---------------------------------------------------------------------------
// npm run seed — recria os dados de demonstração no Supabase.
//
// Roda SÓ na sua máquina, com a service_role do .env.local (nunca vai para o
// front nem para o Netlify). Pode rodar quantas vezes quiser: apaga os dados
// de demo anteriores e grava de novo, com datas relativas a HOJE.
//
// NÃO cria tabelas nem altera o schema; só insere linhas, usuários do Auth e
// arquivos do Storage. Não cria sessão em navegador nenhum.
// ---------------------------------------------------------------------------
import dotenv from 'dotenv';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { DEMO_ADMIN, DEMO_CONTRACTORS, DEMO_PROVIDERS, INITIAL_CONTRACTS, INITIAL_MESSAGES, INITIAL_NOTIFICATIONS, INITIAL_REVIEWS } from '../src/data/mockData';
import { SEED_PENDING_PROVIDERS, SEED_VERIFICATIONS } from '../src/data/verificationSeed';
import { COMPLETE_MARKET_SERVICES } from '../src/data/catalog';
import { DEMO_ACCOUNTS, demoPasswordFor } from '../src/data/demoAccounts';
import { uuidFrom } from '../src/data/ids';
import {
  avaliacaoRow, certificadoRows, condominioRow, contestacaoRow, eventoRows, laudoRow, mensagemRow, notificacaoRow,
  pagamentoRow, pedidoRow, perfilRow, prestadorRow, referenciaRows, servicoRow, verificacaoRow,
  type StoredFile,
} from '../src/data/mappers';
import { uploadFile, type Bucket } from '../src/data/storageFiles';
import type { AppUser, ProviderVerification, VerificationFile } from '../src/types';

dotenv.config({ path: ['.env.local', '.env'] });

const URL_ = process.env.VITE_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !SERVICE || /COLE_AQUI/.test(SERVICE)) {
  console.error('✖ Configure VITE_SUPABASE_URL (.env) e SUPABASE_SERVICE_ROLE_KEY (.env.local).');
  process.exit(1);
}

const sb: SupabaseClient = createClient(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

const step = (msg: string) => console.log(`• ${msg}`);
const fail = (what: string, error: { message: string } | null) => {
  if (error) throw new Error(`${what}: ${error.message}`);
};

// ------------------------------------------------------------------ limpeza --
const TABLES_IN_DELETE_ORDER = [
  'auditoria', 'notificacoes', 'mensagens', 'avaliacoes', 'eventos_pagamento', 'contestacoes', 'laudos',
  'pagamentos', 'pedidos', 'certificados', 'referencias', 'verificacoes', 'servicos', 'condominios', 'prestadores', 'perfis',
];

const clearTables = async () => {
  for (const t of TABLES_IN_DELETE_ORDER) {
    const { error } = await sb.from(t).delete().not('id', 'is', null);
    fail(`limpar ${t}`, error);
  }
};

const clearBucket = async (bucket: Bucket) => {
  // percorre as pastas <user_id>/<pasta>/arquivo
  const walk = async (prefix: string): Promise<string[]> => {
    const { data, error } = await sb.storage.from(bucket).list(prefix, { limit: 1000 });
    if (error) return [];
    const out: string[] = [];
    for (const item of data ?? []) {
      const full = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id) out.push(full); // arquivo
      else out.push(...(await walk(full))); // pasta
    }
    return out;
  };
  const files = await walk('');
  for (let i = 0; i < files.length; i += 100) {
    await sb.storage.from(bucket).remove(files.slice(i, i + 100));
  }
  return files.length;
};

const SEED_USERS: AppUser[] = [DEMO_ADMIN, ...DEMO_CONTRACTORS, ...DEMO_PROVIDERS, ...SEED_PENDING_PROVIDERS];
const SEED_EMAILS = new Set(SEED_USERS.map(u => u.email.toLowerCase()));
const SEED_IDS = new Set(SEED_USERS.map(u => uuidFrom(u.id)));

const clearAuthUsers = async () => {
  let removed = 0;
  for (let page = 1; page < 50; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    fail('listar usuários', error);
    const users = data.users;
    for (const u of users) {
      const email = (u.email ?? '').toLowerCase();
      const fromApp = u.user_metadata?.origem === 'indispense-app' || u.user_metadata?.origem === 'seed';
      if (SEED_EMAILS.has(email) || SEED_IDS.has(u.id) || fromApp || email.endsWith('@demo.indispensefix.com.br')) {
        const { error: e } = await sb.auth.admin.deleteUser(u.id);
        if (!e) removed++;
      }
    }
    if (users.length < 200) break;
  }
  return removed;
};

// ----------------------------------------------------------------- usuários --
const createAuthUser = async (u: AppUser) => {
  const { error } = await sb.auth.admin.createUser({
    id: uuidFrom(u.id),
    email: u.email.toLowerCase(),
    password: demoPasswordFor(u.id),
    email_confirm: true,
    user_metadata: { nome: u.name, perfil: u.role, origem: 'seed' },
  });
  fail(`criar usuário ${u.email}`, error);
};

// ------------------------------------------------------------- arquivos -------
/** Sobe os arquivos de um cadastro e devolve os caminhos por "slot" */
const uploadVerificationFiles = async (v: ProviderVerification) => {
  const owner = uuidFrom(v.providerId);
  const a = v.application;
  const files: Record<string, StoredFile | undefined> = {};
  const put = async (slot: string, f: VerificationFile | undefined, bucket: Bucket, folder: string) => {
    if (!f?.dataUrl) return;
    const path = await uploadFile(sb, bucket, owner, folder, `${slot.replace(/[:]/g, '-')}-${f.name}`, f.dataUrl);
    files[slot] = { name: f.name, kind: f.kind, bucket, path };
  };
  await put('front', a.document.front, 'documentos', 'verificacao');
  await put('back', a.document.back, 'documentos', 'verificacao');
  await put('selfie', a.biometrics.selfie, 'documentos', 'verificacao');
  await put('addressProof', a.compliance.addressProof, 'documentos', 'verificacao');
  await put('criminalRecord', a.compliance.criminalRecord, 'documentos', 'verificacao');
  for (const c of a.experience.certificates) await put(`cert:${c.id}`, c.file, 'documentos', 'certificados');
  for (const [i, p] of a.experience.portfolio.entries()) await put(`portfolio:${i}`, p, 'portfolio', 'portfolio');
  return files;
};

// --------------------------------------------------------------------- main --
const main = async () => {
  console.log('\nIndispense Fix — seed do Supabase\n');

  step('Apagando dados de demo anteriores (tabelas)…');
  await clearTables();
  step('Apagando arquivos do Storage…');
  let removedFiles = 0;
  for (const b of ['documentos', 'laudos', 'portfolio'] as Bucket[]) removedFiles += await clearBucket(b);
  step(`  ${removedFiles} arquivo(s) removido(s)`);
  step('Apagando usuários de demo do Auth…');
  step(`  ${await clearAuthUsers()} usuário(s) removido(s)`);

  step(`Criando ${SEED_USERS.length} usuários no Auth…`);
  for (const u of SEED_USERS) await createAuthUser(u);

  // um gatilho do banco pode já ter criado o perfil: upsert evita conflito
  step('Perfis, condomínios e prestadores…');
  fail('perfis', (await sb.from('perfis').upsert(SEED_USERS.map(perfilRow))).error);
  fail('condominios', (await sb.from('condominios').upsert(DEMO_CONTRACTORS.map(condominioRow))).error);
  const appOf = new Map(SEED_VERIFICATIONS.map(v => [v.providerId, v.application]));
  fail('prestadores', (await sb.from('prestadores').upsert(
    [...DEMO_PROVIDERS, ...SEED_PENDING_PROVIDERS].map(p => prestadorRow(p, appOf.get(p.id))),
  )).error);

  step(`Catálogo: ${COMPLETE_MARKET_SERVICES.length} serviços…`);
  fail('servicos', (await sb.from('servicos').upsert(COMPLETE_MARKET_SERVICES.map(servicoRow))).error);

  step(`Pedidos (${INITIAL_CONTRACTS.length}), pagamentos e linha do tempo do dinheiro…`);
  fail('pedidos', (await sb.from('pedidos').upsert(INITIAL_CONTRACTS.map(pedidoRow))).error);
  fail('pagamentos', (await sb.from('pagamentos').upsert(INITIAL_CONTRACTS.map(pagamentoRow))).error);
  fail('eventos_pagamento', (await sb.from('eventos_pagamento').insert(INITIAL_CONTRACTS.flatMap(eventoRows))).error);
  const disputes = INITIAL_CONTRACTS.map(j => contestacaoRow(j)).filter((r): r is NonNullable<typeof r> => !!r);
  if (disputes.length) fail('contestacoes', (await sb.from('contestacoes').upsert(disputes)).error);

  step('Laudos (com arquivos no Storage)…');
  for (const j of INITIAL_CONTRACTS.filter(x => x.completionNotes)) {
    const owner = uuidFrom(j.providerId);
    const paths: string[] = [];
    for (const name of j.completionProofPhotos ?? []) {
      const isPdf = /\.pdf$/i.test(name);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#f3f4f6"/><text x="320" y="200" text-anchor="middle" font-family="Arial" font-size="24" fill="#374151">${name}</text><text x="320" y="240" text-anchor="middle" font-family="Arial" font-size="16" fill="#b42318">EXEMPLO PARA DEMONSTRAÇÃO</text></svg>`;
      const dataUrl = isPdf
        ? `data:application/pdf;base64,${Buffer.from(`%PDF-1.4\n% Laudo de demonstração: ${name}\n%%EOF\n`).toString('base64')}`
        : `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
      paths.push(await uploadFile(sb, 'laudos', owner, j.id, name, dataUrl));
    }
    fail(`laudo ${j.id}`, (await sb.from('laudos').upsert(laudoRow(j, paths)!)).error);
  }

  step('Avaliações, mensagens e notificações…');
  const reviews = INITIAL_REVIEWS.map(avaliacaoRow).filter((r): r is NonNullable<typeof r> => !!r);
  if (reviews.length) fail('avaliacoes', (await sb.from('avaliacoes').upsert(reviews)).error);
  const msgs = Object.values(INITIAL_MESSAGES).flat().map(mensagemRow);
  if (msgs.length) fail('mensagens', (await sb.from('mensagens').insert(msgs)).error);
  const adminNotifs = SEED_VERIFICATIONS.map(v => ({
    usuario_id: uuidFrom(DEMO_ADMIN.id),
    titulo: 'Novo cadastro para verificação',
    mensagem: `${v.application.personal.fullName} enviou o cadastro de prestador.`,
    lida: false,
    criado_em: v.submittedAt,
  }));
  fail('notificacoes', (await sb.from('notificacoes').insert([...INITIAL_NOTIFICATIONS.map(notificacaoRow), ...adminNotifs])).error);

  step('Fila de verificação: 3 cadastros com documentos no Storage…');
  for (const v of SEED_VERIFICATIONS) {
    const files = await uploadVerificationFiles(v);
    fail(`verificacao ${v.id}`, (await sb.from('verificacoes').upsert(verificacaoRow(v, files))).error);
    const certs = certificadoRows(v, files);
    if (certs.length) fail('certificados', (await sb.from('certificados').upsert(certs)).error);
    const refs = referenciaRows(v);
    if (refs.length) fail('referencias', (await sb.from('referencias').upsert(refs)).error);
  }

  // conferência rápida
  const count = async (t: string) => (await sb.from(t).select('*', { count: 'exact', head: true })).count ?? 0;
  const summary = await Promise.all(['perfis', 'prestadores', 'servicos', 'pedidos', 'pagamentos', 'verificacoes', 'notificacoes'].map(async t => `${t}=${await count(t)}`));
  console.log(`\n✔ Seed concluído: ${summary.join(' · ')}\n`);
  console.log('Contas de demonstração (botões da tela de login):');
  for (const a of Object.values(DEMO_ACCOUNTS)) {
    const label = a.role === 'contractor' ? 'Síndico  ' : a.role === 'provider' ? 'Prestador' : 'Admin    ';
    console.log(`  ${label}  ${a.email.padEnd(44)} ${a.password}`);
  }
  console.log('');
};

main().catch(e => {
  console.error(`\n✖ Seed interrompido: ${e instanceof Error ? e.message : e}\n`);
  process.exit(1);
});

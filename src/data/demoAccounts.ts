// ---------------------------------------------------------------------------
// Contas de demonstração no Supabase Auth (criadas pelo "npm run seed").
// Os botões "Entrar como Síndico / Prestador / Admin" usam estas credenciais.
// São contas de DEMO, sem dados reais — por isso a senha pode ficar no front.
// ---------------------------------------------------------------------------
import type { UserRole } from '../types';

export interface DemoAccount {
  role: UserRole;
  /** id do usuário no app (o uuid no banco é uuidFrom(appId)) */
  appId: string;
  email: string;
  password: string;
}

export const DEMO_ACCOUNTS: Record<UserRole, DemoAccount> = {
  contractor: {
    role: 'contractor',
    appId: 'user-contractor-1',
    email: 'carlos.mendes@mirantedospinheiros.com.br',
    password: 'Sindico@Demo2026',
  },
  provider: {
    role: 'provider',
    appId: 'user-provider-1',
    email: 'eletrica@demo.indispensefix.com.br',
    password: 'Tecnico@Demo2026',
  },
  admin: {
    role: 'admin',
    appId: 'user-admin-master',
    email: 'admin@indispensefix.com.br',
    password: 'Admin@Demo2026',
  },
};

/**
 * Senha dos DEMAIS usuários fictícios do seed (outros técnicos, a outra síndica,
 * cadastros da fila). Serve para o "Ver como técnico/síndico" entrar de verdade
 * como a outra parte do pedido.
 */
export const DEMO_SHARED_PASSWORD = 'Demo@Indispense2026';

export const demoAccountFor = (appId: string) =>
  Object.values(DEMO_ACCOUNTS).find(a => a.appId === appId);

/** Senha de demo de qualquer usuário do seed */
export const demoPasswordFor = (appId: string) => demoAccountFor(appId)?.password ?? DEMO_SHARED_PASSWORD;

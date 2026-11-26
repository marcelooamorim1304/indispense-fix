// Cliente Supabase do front. Se as variáveis não estiverem configuradas (ou
// VITE_USE_SUPABASE=false), `supabase` fica null e o app usa só o navegador.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const wanted = String(import.meta.env.VITE_USE_SUPABASE ?? '').toLowerCase() === 'true';

const configured = !!url && !!anonKey && /^https:\/\//.test(url) && !/COLE_AQUI|sua-chave/i.test(anonKey);

export const supabase: SupabaseClient | null = wanted && configured
  ? createClient(url!, anonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storageKey: 'indispense_sb_auth',
      },
      realtime: { params: { eventsPerSecond: 5 } },
    })
  : null;

/** true quando o app deve tentar o Supabase */
export const supabaseEnabled = supabase !== null;

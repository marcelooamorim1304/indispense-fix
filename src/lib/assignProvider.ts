import type { ProviderUser } from '../types';

/**
 * Escolhe o técnico pela categoria do serviço:
 * 1) quem tem essa categoria como especialidade principal;
 * 2) quem atende a categoria entre as secundárias;
 * 3) apelidos de categorias que não existem nos cadastros (ex.: portões → interfonia);
 * 4) por fim, o primeiro técnico (Técnica Demo Elétrica).
 */
const ALIASES: Array<[RegExp, string]> = [
  [/port[õo]es|automatiza|interfon/i, 'Portaria Remota, CFTV & Interfonia'],
  [/hidr[áa]ulic|bomba|barrilete|esgoto|caixa d/i, 'Hidráulica, Barriletes & Bombas de Recalque'],
  [/fachada|pintura|piso|imperme|civil/i, 'Restauração de Fachadas & Impermeabilização'],
  [/inc[êe]ndio|avcb|spda|extintor/i, 'Prevenção de Incêndio (AVCB & SPDA)'],
  [/elevador/i, 'Manutenção e Auditoria de Elevadores'],
  [/el[ée]tric|qgbt|disjuntor|climatiza|ar-condicionado|pmoc/i, 'Elétrica Predial & QGBT'],
];

/** Só prestador homologado recebe chamado (cadastro em análise/reprovado/com pendência fica de fora) */
export const canReceiveJobs = (p: ProviderUser) => !p.verificationStatus || p.verificationStatus === 'aprovado';

export const pickProviderFor = (category: string, allProviders: ProviderUser[]): ProviderUser => {
  const providers = allProviders.filter(canReceiveJobs);
  const byPrimary = (cat: string) => providers.find(p => p.categories[0] === cat);
  const byAny = (cat: string) => providers.find(p => p.categories.includes(cat));
  const alias = ALIASES.find(([re]) => re.test(category))?.[1];
  return (
    byPrimary(category) ??
    (alias ? byPrimary(alias) : undefined) ??
    byAny(category) ??
    (alias ? byAny(alias) : undefined) ??
    providers[0]
  );
};

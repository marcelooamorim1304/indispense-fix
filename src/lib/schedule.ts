// Horário da visita: nunca no passado.
export type Period = 'manha' | 'tarde';

const WINDOWS: Record<Period, { def: number; lastStart: number }> = {
  manha: { def: 9 * 60, lastStart: 11 * 60 },  // 8h–12h: última visita começa 11:00
  tarde: { def: 14 * 60, lastStart: 17 * 60 }, // 13h–18h: última visita começa 17:00
};
const LEAD_MIN = 30; // antecedência mínima para o técnico chegar

const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/**
 * Em outro dia: horário padrão do período.
 * Hoje: próximo horário cheio/meia hora ≥ agora + 30 min, dentro do período; senão `null` (indisponível).
 * Ex.: hoje 10:12 → manhã 11:00 · hoje 11:10 → manhã indisponível, tarde 14:00.
 */
export const visitTime = (period: Period, isToday: boolean, now = new Date()): string | null => {
  const w = WINDOWS[period];
  if (!isToday) return hhmm(w.def);
  const earliest = Math.ceil((now.getHours() * 60 + now.getMinutes() + LEAD_MIN) / 30) * 30;
  const t = Math.max(w.def, earliest);
  return t <= w.lastStart ? hhmm(t) : null;
};

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Data/hora da visita para um pedido: mantém a combinada se ainda estiver no futuro;
 * senão, o próximo horário válido (hoje, ou amanhã às 09:00).
 */
export const nextVisit = (date?: string, time?: string, now = new Date()): { date: string; time: string } => {
  const today = isoDate(now);
  if (date && time && /^\d{2}:\d{2}$/.test(time)) {
    if (new Date(`${date}T${time}:00`).getTime() > now.getTime()) return { date, time };
  } else if (date && date > today && time) {
    return { date, time };
  }
  const t = visitTime('manha', true, now) ?? visitTime('tarde', true, now);
  if (t) return { date: today, time: t };
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return { date: isoDate(tomorrow), time: visitTime('manha', false)! };
};

/** Algum período ainda disponível hoje? */
export const hasSlotToday = (now = new Date()) => visitTime('manha', true, now) !== null || visitTime('tarde', true, now) !== null;

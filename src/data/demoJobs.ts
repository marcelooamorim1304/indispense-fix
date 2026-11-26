// ---------------------------------------------------------------------------
// Pedidos da demonstração — TODAS as datas são relativas ao momento em que a
// página carrega (e "Resetar demo" recarrega a página, recriando tudo).
//
// Roteiro que estes dados sustentam:
//  • Síndico Carlos (Mirante dos Pinheiros): 1 serviço em execução, R$ 850 em custódia,
//    com o MESMO técnico do "Ver como técnico" (Rafael · Técnica Demo Elétrica).
//  • Técnico Rafael: 1 chamado novo para aceitar + 1 em execução para concluir.
//    Carteira coerente: histórico de repasses já transferidos + 1 liberado disponível.
//  • Admin: custódia, receita realizada (liberados) e prevista (em custódia).
// ---------------------------------------------------------------------------
import { ContractJob, ChatMessage, NotificationItem, Review, EscrowPayment, EscrowEvent } from '../types';
import { splitAmount } from '../lib/escrow';

/** ISO de "hoje + dias" às hh:mm (horário local) */
const at = (days: number, hh = 10, mm = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
};
/** AAAA-MM-DD local de "hoje + dias" */
const day = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const ev = (type: EscrowEvent['type'], iso: string, note?: string): EscrowEvent => ({ type, at: iso, ...(note ? { note } : {}) });

const CARLOS = {
  contractorId: 'user-contractor-1',
  contractorName: 'Carlos Mendes (Condomínio Edifício Mirante dos Pinheiros)',
  condoName: 'Condomínio Edifício Mirante dos Pinheiros',
  condoAddress: 'Av. das Esmeraldas, 820 - Bairro Esmeralda, Marília - SP',
};
const MARIANA = {
  contractorId: 'user-contractor-2',
  contractorName: 'Mariana Duarte Siqueira (Residencial Jardim das Oliveiras)',
  condoName: 'Residencial Jardim das Oliveiras',
  condoAddress: 'Rua Bahia, 1450 - Fragata, Marília - SP',
};
const RAFAEL = { providerId: 'user-provider-1', providerName: 'Técnica Demo Elétrica' };

const pay = (jobId: string, amount: number, p: Partial<EscrowPayment>): EscrowPayment => ({
  id: `pay-${jobId.replace('job-', '')}`,
  jobId,
  ...splitAmount(amount),
  status: 'pendente_pagamento',
  method: 'pix',
  escrowCustodyCode: `IFX-${jobId.replace('job-', '')}-CUST`,
  events: [],
  ...p,
});

/** Pedido concluído e liberado; `withdrawnDays` = técnico já transferiu para a conta */
const released = (
  jobId: string,
  amount: number,
  paidDays: number,
  releasedDays: number,
  withdrawnDays?: number,
): EscrowPayment => {
  const s = splitAmount(amount);
  const events = [
    ev('pago', at(paidDays, 9, 40), 'Pix'),
    ev('custodia', at(paidDays, 9, 40)),
    ev('aguardando_aprovacao', at(releasedDays, 8, 30)),
    ev('liberado', at(releasedDays, 11, 15)),
    ...(withdrawnDays !== undefined ? [ev('sacado', at(withdrawnDays, 16, 0))] : []),
  ];
  return pay(jobId, amount, {
    status: 'liberado_ao_prestador',
    paidAt: at(paidDays, 9, 40),
    releasedAt: at(releasedDays, 11, 15),
    releasedNet: s.providerNet,
    ...(withdrawnDays !== undefined ? { withdrawnAt: at(withdrawnDays, 16, 0) } : {}),
    events,
  });
};

export const INITIAL_CONTRACTS: ContractJob[] = [
  // 1) Síndico Carlos — EM EXECUÇÃO agora, pago ontem (R$ 850 em custódia).
  //    O técnico conclui e envia o laudo; depois o síndico aprova ou contesta.
  {
    id: 'job-201',
    title: 'Revisão do quadro geral (QGBT) e troca de disjuntores do hall',
    category: 'Elétrica Predial & QGBT',
    ...CARLOS,
    ...RAFAEL,
    serviceId: 'srv-2',
    description: 'Disjuntor do hall do bloco B desarma quando a bomba liga. Revisar o QGBT, reapertar conexões e trocar os disjuntores do hall.\nLocal: subsolo, casa de máquinas.',
    urgency: 'alta',
    agreedPrice: 850,
    scheduledDate: day(0),
    scheduledTime: '08:00',
    status: 'em_execucao',
    escrowPayment: pay('job-201', 850, {
      status: 'retido_escrow',
      paidAt: at(-1, 15, 20),
      events: [ev('pago', at(-1, 15, 20), 'Pix'), ev('custodia', at(-1, 15, 20))],
    }),
    createdAt: at(-1, 15, 5),
    updatedAt: at(0, 8, 10),
    contractorReviewed: false,
    providerReviewed: false,
  },

  // 2) Chamado NOVO para o técnico Rafael (de outro condomínio), aguardando aceite.
  {
    id: 'job-202',
    title: 'Troca da iluminação de emergência das escadas',
    category: 'Elétrica Predial & QGBT',
    ...MARIANA,
    ...RAFAEL,
    serviceId: 'srv-1',
    description: 'Seis luminárias de emergência das escadas não acendem no teste mensal. Substituir baterias ou luminárias e testar autonomia.',
    urgency: 'normal',
    agreedPrice: 620,
    scheduledDate: day(1),
    scheduledTime: '14:00',
    status: 'solicitado',
    escrowPayment: pay('job-202', 620, {}),
    createdAt: at(0, 7, 45),
    updatedAt: at(0, 7, 45),
    contractorReviewed: false,
    providerReviewed: false,
  },

  // 2b) Síndico Carlos — técnico de hidráulica CONCLUIU ontem; falta a aprovação do síndico
  //     (prazo de 3 dias correndo, R$ 480 em custódia).
  {
    id: 'job-196',
    title: 'Revisão preventiva das bombas de recalque',
    category: 'Hidráulica, Barriletes & Bombas de Recalque',
    ...CARLOS,
    providerId: 'user-provider-2',
    providerName: 'Demo Hidráulica',
    serviceId: 'hidraulica-boia-barrilete',
    description: 'Bomba 2 fazendo barulho ao ligar. Revisar as duas bombas de recalque, a boia elétrica e o quadro de comando.\nLocal: casa de bombas, térreo.',
    urgency: 'normal',
    agreedPrice: 480,
    scheduledDate: day(-1),
    scheduledTime: '09:00',
    status: 'aguardando_vistoria',
    escrowPayment: pay('job-196', 480, {
      status: 'retido_escrow',
      paidAt: at(-3, 10, 5),
      events: [ev('pago', at(-3, 10, 5), 'Pix'), ev('custodia', at(-3, 10, 5)), ev('aguardando_aprovacao', at(-1, 11, 40))],
    }),
    createdAt: at(-3, 9, 50),
    updatedAt: at(-1, 11, 40),
    approvalDeadline: at(2, 11, 40),
    completionNotes: 'Rolamento da bomba 2 trocado e as duas bombas testadas em revezamento. Boia elétrica regulada; quadro de comando sem aquecimento.',
    completionProofPhotos: ['bombas_recalque_revisadas.jpg', 'relatorio_bombas.pdf'],
    contractorReviewed: false,
    providerReviewed: false,
  },

  // 3) Liberado há 5 dias — ainda na carteira do técnico ("Disponível").
  {
    id: 'job-188',
    title: 'Termografia e reaperto do painel geral',
    category: 'Elétrica Predial & QGBT',
    ...MARIANA,
    ...RAFAEL,
    serviceId: 'srv-2',
    description: 'Inspeção termográfica do painel geral com laudo e ART.',
    urgency: 'normal',
    agreedPrice: 1250,
    scheduledDate: day(-6),
    scheduledTime: '09:00',
    status: 'concluido',
    escrowPayment: released('job-188', 1250, -8, -5),
    createdAt: at(-9, 14, 0),
    updatedAt: at(-5, 11, 15),
    completionNotes: 'Painel inspecionado com câmera termográfica; 4 conexões reapertadas. Laudo e ART anexados.',
    completionProofPhotos: ['termografia_painel_geral.png', 'laudo_ART.pdf'],
    contractorReviewed: true,
    providerReviewed: true,
  },

  // 4) Síndico Carlos — concluído há ~2 semanas, já transferido ao técnico.
  {
    id: 'job-190',
    title: 'Vistoria do barrilete e do quadro de bombas',
    category: 'Elétrica Predial & QGBT',
    ...CARLOS,
    ...RAFAEL,
    serviceId: 'srv-1',
    description: 'Vistoria preventiva do quadro de comando das bombas e do barrilete no subsolo.',
    urgency: 'normal',
    agreedPrice: 680,
    scheduledDate: day(-12),
    scheduledTime: '09:00',
    status: 'concluido',
    escrowPayment: released('job-190', 680, -14, -11, -9),
    createdAt: at(-15, 10, 0),
    updatedAt: at(-9, 16, 0),
    completionNotes: 'Quadro de bombas revisado, contatoras testadas e barrilete sem vazamentos.',
    contractorReviewed: true,
    providerReviewed: true,
  },

  // 5) Concluído há ~4 semanas, já transferido ao técnico.
  {
    id: 'job-180',
    title: 'Adequação do quadro de distribuição do salão de festas',
    category: 'Elétrica Predial & QGBT',
    ...MARIANA,
    ...RAFAEL,
    serviceId: 'srv-1',
    description: 'Separar circuitos de tomadas e iluminação do salão de festas e instalar DR.',
    urgency: 'normal',
    agreedPrice: 950,
    scheduledDate: day(-27),
    scheduledTime: '14:00',
    status: 'concluido',
    escrowPayment: released('job-180', 950, -29, -26, -24),
    createdAt: at(-30, 11, 0),
    updatedAt: at(-24, 16, 0),
    completionNotes: 'Circuitos separados e DR instalado e testado.',
    contractorReviewed: true,
    providerReviewed: true,
  },

  // 6) Síndico Carlos — elevadores, outro técnico, concluído há 3 semanas.
  {
    id: 'job-175',
    title: 'Auditoria técnica e laudo anual dos elevadores',
    category: 'Manutenção e Auditoria de Elevadores',
    ...CARLOS,
    providerId: 'user-provider-6',
    providerName: 'Demo Elevadores',
    serviceId: 'srv-12',
    description: 'Inspeção de segurança dos 2 elevadores com teste de limitador e emissão do laudo anual.',
    urgency: 'normal',
    agreedPrice: 1400,
    scheduledDate: day(-21),
    scheduledTime: '09:00',
    status: 'concluido',
    escrowPayment: released('job-175', 1400, -23, -20, -18),
    createdAt: at(-24, 11, 0),
    updatedAt: at(-18, 16, 0),
    completionNotes: 'Laudo anual entregue com ART. Elevadores em conformidade.',
    contractorReviewed: true,
    providerReviewed: true,
  },
];

const CENTRAL = { senderId: 'indispense-central', senderName: 'Central Indispense Fix', senderRole: 'intermediary' as const };

export const INITIAL_MESSAGES: Record<string, ChatMessage[]> = {
  'job-201': [
    { id: 'msg-201-1', jobId: 'job-201', senderId: 'user-contractor-1', senderName: 'Carlos Mendes', senderRole: 'contractor', text: 'O disjuntor do hall do bloco B desarma toda vez que a bomba liga. Conseguem vir amanhã cedo?', timestamp: at(-1, 15, 6) },
    { id: 'msg-201-2', jobId: 'job-201', ...CENTRAL, text: 'Pedido recebido. O Rafael, da Técnica Demo Elétrica, atende amanhã às 8h. O pagamento de R$ 850,00 fica em custódia até você aprovar o serviço.', timestamp: at(-1, 15, 12) },
    { id: 'msg-201-3', jobId: 'job-201', ...CENTRAL, text: 'Pagamento de R$ 850,00 confirmado e guardado em garantia.', timestamp: at(-1, 15, 21) },
    { id: 'msg-201-4', jobId: 'job-201', senderId: 'user-provider-1', senderName: 'Rafael Nogueira', senderRole: 'provider', text: 'Cheguei ao condomínio e já estou no QGBT do subsolo. Aviso quando terminar.', timestamp: at(0, 8, 10) },
  ],
  'job-196': [
    { id: 'msg-196-1', jobId: 'job-196', ...CENTRAL, text: 'Pagamento de R$ 480,00 confirmado e guardado em garantia. A Demo Hidráulica atende amanhã às 9h.', timestamp: at(-3, 10, 6) },
    { id: 'msg-196-2', jobId: 'job-196', ...CENTRAL, text: 'O técnico concluiu o serviço e enviou o laudo. Você tem 3 dias para aprovar ou relatar um problema; depois disso o pagamento é liberado automaticamente.', timestamp: at(-1, 11, 41) },
  ],
  'job-202': [
    { id: 'msg-202-1', jobId: 'job-202', ...CENTRAL, text: 'Chamado recebido do Residencial Jardim das Oliveiras: troca da iluminação de emergência das escadas. Aguardando o aceite do técnico.', timestamp: at(0, 7, 46) },
  ],
};

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  { id: 'notif-196', userId: 'user-contractor-1', title: 'Serviço concluído — falta sua aprovação', message: 'Demo Hidráulica finalizou "Revisão preventiva das bombas de recalque" e enviou o laudo. Aprove para liberar o pagamento.', type: 'success', read: false, linkJobId: 'job-196', createdAt: at(-1, 11, 40) },
  { id: 'notif-201', userId: 'user-contractor-1', title: 'Técnico no local', message: 'Rafael (Técnica Demo Elétrica) iniciou o serviço no QGBT. O pagamento segue em custódia.', type: 'info', read: false, linkJobId: 'job-201', createdAt: at(0, 8, 10) },
  { id: 'notif-202', userId: 'user-provider-1', title: 'Novo chamado', message: 'Residencial Jardim das Oliveiras: troca da iluminação de emergência das escadas, amanhã às 14h.', type: 'info', read: false, linkJobId: 'job-202', createdAt: at(0, 7, 46) },
  { id: 'notif-188', userId: 'user-provider-1', title: 'Pagamento liberado', message: 'R$ 1.100,00 do serviço "Termografia e reaperto do painel geral" estão disponíveis na sua carteira.', type: 'payment', read: true, linkJobId: 'job-188', createdAt: at(-5, 11, 15) },
];

export const INITIAL_REVIEWS: Review[] = [
  {
    id: 'rev-190', jobId: 'job-190', authorId: 'user-contractor-1', authorName: 'Carlos Mendes (Síndico)', authorRole: 'contractor',
    targetId: 'user-provider-1', targetRole: 'provider', rating: 5,
    comment: 'Pontual e organizado. Explicou o que encontrou no quadro das bombas e deixou tudo limpo.',
    criteria: { punctuality: 5, cleanliness: 5, technicalStandard: 5 }, createdAt: at(-11, 12, 0),
  },
  {
    id: 'rev-175', jobId: 'job-175', authorId: 'user-contractor-1', authorName: 'Carlos Mendes (Síndico)', authorRole: 'contractor',
    targetId: 'user-provider-6', targetRole: 'provider', rating: 5,
    comment: 'Laudo dos elevadores entregue no mesmo dia, com ART. Recomendo.',
    criteria: { punctuality: 5, cleanliness: 5, technicalStandard: 5 }, createdAt: at(-20, 12, 0),
  },
];

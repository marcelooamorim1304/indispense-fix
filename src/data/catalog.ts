// ---------------------------------------------------------------------------
// Catálogo de serviços da vitrine do síndico (fonte única: telas + seed do banco)
// ---------------------------------------------------------------------------
import type { ServicePreset } from '../components/customer/QuickOrderModal';

export type CategoryKey = 'eletrica' | 'hidraulica' | 'ar' | 'portoes' | 'civil' | 'avcb' | 'elevador';

export interface ManagedServiceItem extends ServicePreset {
  categoryKey: CategoryKey;
  warranty: string;
  tags: string[];
}

// Catálogo: a vitrine fala a língua do síndico; o detalhe técnico aparece no pedido.
export const COMPLETE_MARKET_SERVICES: ManagedServiceItem[] = [
  // Elétrica
  {
    id: 'eletrica-disjuntores', title: 'Troca de disjuntor', category: 'Elétrica Predial & QGBT', categoryKey: 'eletrica',
    shortDesc: 'Disjuntor desarmando ou queimado no quadro de luz.',
    details: 'Substituição e dimensionamento de disjuntores termomagnéticos e DR no quadro de força.',
    basePrice: 120, iconName: 'Zap', warranty: 'Garantia de 90 dias',
    tags: ['disjuntor', 'desarmando', 'quadro', 'curto', 'dr', 'eletricista', 'fase', 'tomada', 'luz'],
  },
  {
    id: 'eletrica-qgbt', title: 'Revisão do quadro geral de energia', category: 'Elétrica Predial & QGBT', categoryKey: 'eletrica',
    shortDesc: 'Revisão preventiva do quadro principal, com laudo.',
    details: 'Reaperto, termografia preventiva e balanceamento de fases no QGBT. Inclui laudo técnico.',
    basePrice: 280, iconName: 'Zap', warranty: 'Garantia de 180 dias',
    tags: ['qgbt', 'barramento', 'termografia', 'aquecimento', 'painel', 'força', 'quadro', 'laudo'],
  },
  {
    id: 'eletrica-lampadas-led', title: 'Troca de lâmpadas em garagem e escadas', category: 'Elétrica Predial & QGBT', categoryKey: 'eletrica',
    shortDesc: 'Lâmpadas queimadas ou piscando nas áreas comuns.',
    details: 'Troca de tubulares LED T8, reatores e sensores de presença em corredores e garagens.',
    basePrice: 90, iconName: 'Zap', warranty: 'Garantia de 90 dias',
    tags: ['lampada', 'led', 'tubular', 'garagem', 'escada', 'corredor', 'iluminacao', 'piscando'],
  },
  // Hidráulica
  {
    id: 'hidraulica-prumada-coluna', title: 'Desentupimento de coluna de esgoto', category: 'Hidráulica, Barriletes & Bombas de Recalque', categoryKey: 'hidraulica',
    shortDesc: 'Ralo voltando ou esgoto entupido em vários andares.',
    details: 'Desobstrução com máquina rotativa (K-50/K-500) em colunas prediais de esgoto e águas pluviais.',
    basePrice: 350, iconName: 'Droplets', warranty: 'Garantia de 90 dias',
    tags: ['prumada', 'coluna', 'desentupimento', 'esgoto', 'ralo', 'entupido', 'entupimento'],
  },
  {
    id: 'hidraulica-boia-barrilete', title: 'Conserto da boia da caixa d’água', category: 'Hidráulica, Barriletes & Bombas de Recalque', categoryKey: 'hidraulica',
    shortDesc: 'Caixa d’água transbordando ou sem encher.',
    details: 'Troca de torneira de boia mecânica/magnética e reparo no barrilete das caixas.',
    basePrice: 180, iconName: 'Droplets', warranty: 'Garantia de 90 dias',
    tags: ['boia', 'barrilete', 'caixa dagua', 'caixa d agua', 'transbordando', 'registro', 'valvula', 'agua'],
  },
  {
    id: 'hidraulica-valvula-descarga', title: 'Conserto de descarga vazando', category: 'Hidráulica, Barriletes & Bombas de Recalque', categoryKey: 'hidraulica',
    shortDesc: 'Água correndo sem parar no vaso sanitário.',
    details: 'Troca de reparo, mola e vedação em válvulas Hydra Max, Duo e Docol.',
    basePrice: 140, iconName: 'Droplets', warranty: 'Garantia de 90 dias',
    tags: ['hydra', 'docol', 'descarga', 'vazamento', 'vaso', 'agua correndo', 'vazando'],
  },
  // Ar-condicionado
  {
    id: 'ar-higienizacao-split', title: 'Limpeza de ar-condicionado', category: 'Climatização & PMOC', categoryKey: 'ar',
    shortDesc: 'Para portaria, academia ou salão. Inclui relatório.',
    details: 'Limpeza química com bactericida aprovado pela Anvisa na evaporadora e na turbina.',
    basePrice: 160, iconName: 'Wind', warranty: 'Garantia de 60 dias',
    tags: ['higienizacao', 'limpeza', 'split', 'portaria', 'academia', 'ar', 'filtro', 'mofo'],
  },
  {
    id: 'ar-carga-gas-r410a', title: 'Ar-condicionado que não gela', category: 'Climatização & PMOC', categoryKey: 'ar',
    shortDesc: 'Teste de vazamento e recarga de gás.',
    details: 'Vácuo, teste de estanqueidade e recarga de gás R410A pesada na balança.',
    basePrice: 250, iconName: 'Wind', warranty: 'Garantia de 90 dias',
    tags: ['gas', 'r410a', 'nao gela', 'não gela', 'ar condicionado', 'quente'],
  },
  {
    id: 'ar-instalacao-split-12000', title: 'Instalação de ar-condicionado', category: 'Climatização & PMOC', categoryKey: 'ar',
    shortDesc: 'Instalação completa de split de até 12.000 BTUs.',
    details: 'Tubulação de cobre isolada, suporte externo, vácuo e teste do dreno.',
    basePrice: 480, iconName: 'Wind', warranty: 'Garantia de 1 ano',
    tags: ['instalacao', 'split', 'inverter', '12000', 'btu', 'ar novo'],
  },
  // Portões e interfone
  {
    id: 'portao-manutencao-preventiva', title: 'Manutenção do portão da garagem', category: 'Portões & Automatização', categoryKey: 'portoes',
    shortDesc: 'Portão travando, lento ou fazendo barulho.',
    details: 'Ajuste de embreagem e fim de curso, lubrificação da cremalheira e teste da fotocélula.',
    basePrice: 220, iconName: 'Key', warranty: 'Garantia de 90 dias',
    tags: ['portao', 'portão', 'motor', 'travou', 'travado', 'garagem', 'nao fecha', 'controle'],
  },
  {
    id: 'portao-molas-corta-fogo', title: 'Ajuste de porta corta-fogo', category: 'Portões & Automatização', categoryKey: 'portoes',
    shortDesc: 'Porta batendo forte ou não fechando sozinha.',
    details: 'Regulagem da mola aérea e da velocidade de fechamento, conforme exigência do AVCB.',
    basePrice: 130, iconName: 'Key', warranty: 'Garantia de 90 dias',
    tags: ['mola', 'corta fogo', 'porta', 'batendo', 'escada'],
  },
  {
    id: 'portao-troca-interfone', title: 'Troca de interfone', category: 'Portões & Automatização', categoryKey: 'portoes',
    shortDesc: 'Interfone mudo ou sem chamar, no apartamento ou na portaria.',
    details: 'Troca do monofone, teste de ramal, tom de discagem e campainha.',
    basePrice: 150, iconName: 'Key', warranty: 'Garantia de 90 dias',
    tags: ['interfone', 'ramal', 'mudo', 'campainha', 'portaria', 'camera', 'cftv'],
  },
  // Elevador
  {
    id: 'elevador-vistoria', title: 'Vistoria independente de elevador', category: 'Manutenção e Auditoria de Elevadores', categoryKey: 'elevador',
    shortDesc: 'Segunda opinião sobre o elevador e o orçamento da conservadora.',
    details: 'Inspeção técnica independente da casa de máquinas, cabos e portas, com relatório para assembleia.',
    basePrice: 380, iconName: 'ArrowUpDown', warranty: 'Relatório técnico incluso',
    tags: ['elevador', 'parado', 'barulho', 'conservadora', 'desnivelado', 'porta do elevador'],
  },
  // Pintura e reparos
  {
    id: 'civil-retoque-pintura', title: 'Retoque de pintura', category: 'Restauração de Fachadas & Impermeabilização', categoryKey: 'civil',
    shortDesc: 'Paredes do hall e da garagem descascando ou manchadas.',
    details: 'Massa acrílica, lixamento e pintura com tinta acrílica lavável.',
    basePrice: 320, iconName: 'Paintbrush', warranty: 'Garantia de 90 dias',
    tags: ['pintura', 'retoque', 'hall', 'garagem', 'tinta', 'parede', 'descascando'],
  },
  {
    id: 'civil-pisos-soltos', title: 'Conserto de piso solto', category: 'Restauração de Fachadas & Impermeabilização', categoryKey: 'civil',
    shortDesc: 'Pisos soltos ou ocos nas áreas comuns.',
    details: 'Remoção, regularização com argamassa AC-III e rejunte impermeável.',
    basePrice: 290, iconName: 'Paintbrush', warranty: 'Garantia de 180 dias',
    tags: ['piso', 'solto', 'oco', 'ceramica', 'porcelanato', 'calcada'],
  },
  {
    id: 'civil-vedacao-silicone', title: 'Vedação contra infiltração em janelas', category: 'Restauração de Fachadas & Impermeabilização', categoryKey: 'civil',
    shortDesc: 'Água da chuva entrando pelas janelas ou juntas.',
    details: 'Aplicação de selante PU 40 em caixilhos e juntas de dilatação.',
    basePrice: 210, iconName: 'Paintbrush', warranty: 'Garantia de 1 ano',
    tags: ['silicone', 'vedacao', 'janela', 'infiltracao', 'infiltração', 'chuva', 'rachadura', 'trinca'],
  },
  // Segurança e incêndio
  {
    id: 'avcb-extintores-lote', title: 'Recarga de extintores', category: 'Prevenção de Incêndio (AVCB & SPDA)', categoryKey: 'avcb',
    shortDesc: 'Lote de até 10 extintores, com selo do Inmetro.',
    details: 'Recarga com pó ABC, teste hidrostático do cilindro e selo Inmetro.',
    basePrice: 450, iconName: 'Flame', warranty: 'Selo válido por 1 ano',
    tags: ['extintor', 'recarga', 'inmetro', 'avcb', 'bombeiros', 'vencido'],
  },
  {
    id: 'avcb-luzes-emergencia', title: 'Luzes de emergência', category: 'Prevenção de Incêndio (AVCB & SPDA)', categoryKey: 'avcb',
    shortDesc: 'Troca e teste das luzes de emergência das rotas de fuga.',
    details: 'Substituição de blocos autônomos de LED e teste de baterias nas rotas de fuga.',
    basePrice: 190, iconName: 'Flame', warranty: 'Garantia de 1 ano',
    tags: ['luz de emergencia', 'luz de emergência', 'emergencia', 'escada', 'rota de fuga', 'bateria', 'apagada'],
  },
  {
    id: 'avcb-spda-laudo', title: 'Laudo do para-raios', category: 'Prevenção de Incêndio (AVCB & SPDA)', categoryKey: 'avcb',
    shortDesc: 'Medição e laudo com ART, exigido para o AVCB.',
    details: 'Medição ôhmica com terrômetro calibrado (NBR 5419), vistoria de descidas e ART de engenheiro.',
    basePrice: 680, iconName: 'Flame', warranty: 'Laudo válido por 1 ano',
    tags: ['spda', 'para-raio', 'para-raios', 'laudo', 'art', 'aterramento', 'bombeiros'],
  },
];

export const CUSTOMER_SERVICES: ServicePreset[] = COMPLETE_MARKET_SERVICES;

/**
 * Serviço de Triagem Híbrida de Problemas Prediais e Facilities
 * Camada 1: Dicionário e Fuzzy Matching Local (Debounce 300ms, sub-milissegundo)
 * Camada 2: Fallback Inteligente com Google Gemini API (@google/genai)
 */

export interface TriageResult {
  serviceId: string;
  suggestedCategory: string;
  urgency: 'baixa' | 'normal' | 'alta' | 'emergencial';
  explanation: string;
  source: 'fast_dictionary' | 'gemini_ai';
  confidence: number;
}

interface LocalRule {
  serviceId: string;
  suggestedCategory: string;
  defaultUrgency: 'baixa' | 'normal' | 'alta' | 'emergencial';
  keywords: string[];
  explanation: string;
}

const LOCAL_RULES: LocalRule[] = [
  {
    serviceId: 'srv-eletrica',
    suggestedCategory: 'Elétrica Predial & Quadros QGBT',
    defaultUrgency: 'alta',
    keywords: [
      'tomada', 'tomada quebrada', 'tomada queimada', 'curto', 'curto-circuito', 
      'disjuntor', 'desarmando', 'caindo a chave', 'quadro de luz', 'quadro eletrico', 
      'qgbt', 'cheiro de queimado', 'faisca', 'fiação', 'cabo derretido', 'sem luz', 
      'meia fase', 'oscilação de luz', 'lampada piscando', 'choque eletrico', 
      'termofusível', 'dps', 'barramento', 'queda de tensao', 'subestacao', 'transformador'
    ],
    explanation: 'Detectamos indícios de falha elétrica ou sobrecarga que exigem técnico credenciado para testes e adequação à NBR 5410.'
  },
  {
    serviceId: 'srv-hidraulica',
    suggestedCategory: 'Hidráulica & Bombas de Recalque',
    defaultUrgency: 'alta',
    keywords: [
      'vazamento', 'pingando', 'vazando', 'cano furado', 'cano quebrado', 'infiltração', 
      'teto da garagem', 'teto vazando', 'agua suja', 'agua escura', 'bomba', 'bomba de agua', 
      'bomba fazendo barulho', 'bomba desarmou', 'recalque', 'barrilete', 'caixa d\'agua', 
      'caixa dagua', 'cisterna', 'pressurizador', 'registro espanado', 'torneira vazando', 
      'prumada', 'pressao baixa', 'sem pressao', 'valvula hydra', 'ralo voltando', 'esgoto'
    ],
    explanation: 'Problema hidráulico crítico envolvendo rede de distribuição, bombas ou reservatórios, com risco de desperdício ou desabastecimento.'
  },
  {
    serviceId: 'srv-incendio',
    suggestedCategory: 'Segurança Contra Incêndio (AVCB & SPDA)',
    defaultUrgency: 'emergencial',
    keywords: [
      'luz de emergencia', 'luz de emergência', 'apagada', 'alarme de incendio', 
      'alarme apitando', 'avcb', 'clcb', 'bombeiros', 'hidrante', 'mangueira furada', 
      'porta corta-fogo', 'porta corta fogo', 'extintor vencido', 'spda', 'para-raios', 
      'para raio', 'sensor de fumaca', 'sprinkler', 'sinalizacao de emergencia'
    ],
    explanation: 'Item obrigatório do Auto de Vistoria do Corpo de Bombeiros (AVCB) que impacta a segurança da edificação e conformidade legal.'
  },
  {
    serviceId: 'srv-cftv',
    suggestedCategory: 'Automação, Interfonia & CFTV',
    defaultUrgency: 'alta',
    keywords: [
      'portao', 'portão', 'portao nao fecha', 'portao travado', 'motor do portao', 
      'braço do portao', 'motor queimado', 'controle nao abre', 'interfone', 'interfonia', 
      'interfone mudo', 'camera', 'câmera', 'cftv', 'sem imagem', 'dvr', 'nvr', 
      'controle de acesso', 'tag nao abre', 'biometria', 'fechadura eletrica', 
      'fechadura eletroima', 'eletroima'
    ],
    explanation: 'Falha em sistema de automação ou segurança patrimonial que compromete o acesso e a proteção dos condôminos.'
  },
  {
    serviceId: 'srv-civil',
    suggestedCategory: 'Manutenção Civil & Fachadas',
    defaultUrgency: 'normal',
    keywords: [
      'rachadura', 'trinca', 'fissura', 'pastilha solta', 'pastilha caindo', 
      'reboco caindo', 'infiltracao na laje', 'laje descascando', 'ferragem exposta', 
      'piso quebrado', 'buraco na garagem', 'corrimão frouxo', 'pintura descascando', 
      'umidade na parede', 'mofo na fachada', 'telhado quebrado', 'telha quebrada', 'calha entupida'
    ],
    explanation: 'Patologia civil ou estrutural que necessita de vistoria técnica predial e estanqueidade conforme NBR 16280.'
  },
  {
    serviceId: 'srv-climatizacao',
    suggestedCategory: 'Ar-condicionado & Climatização (PMOC)',
    defaultUrgency: 'normal',
    keywords: [
      'ar condicionado', 'ar-condicionado', 'split', 'chiller', 'vrf', 
      'pingando dentro', 'nao gela', 'não gela', 'cheiro de mofo', 'pmoc', 
      'duto sujo', 'filtro sujo', 'gas do ar', 'condensadora fazendo barulho'
    ],
    explanation: 'Manutenção de climatização predial para garantir conforto térmico e conformidade com a Lei do PMOC (Lei 13.589/18).'
  },
  {
    serviceId: 'srv-elevadores',
    suggestedCategory: 'Auditoria Independente de Elevadores',
    defaultUrgency: 'alta',
    keywords: [
      'elevador', 'elevador quebrado', 'elevador parou', 'elevador travado', 
      'trancado no elevador', 'barulho no elevador', 'barulho no poco', 'desnivelado', 
      'porta do elevador nao fecha', 'auditoria de elevador', 'orcamento da conservadora', 
      'cabo de aco do elevador'
    ],
    explanation: 'Inspeção pericial independente para auditar a conservadora, garantindo a integridade dos passageiros e custos justos.'
  }
];

/**
 * Camada 1: Dicionário Rápido Local (Execução em <1ms)
 */
export function classifyLocally(query: string): TriageResult | null {
  if (!query || query.trim().length < 3) return null;

  const normalized = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  let bestMatch: LocalRule | null = null;
  let maxScore = 0;

  for (const rule of LOCAL_RULES) {
    let score = 0;
    for (const keyword of rule.keywords) {
      const normalizedKeyword = keyword
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

      if (normalized.includes(normalizedKeyword)) {
        // Frase inteira vale mais do que palavra única
        score += normalizedKeyword.split(' ').length * 2;
      }
    }

    if (score > maxScore) {
      maxScore = score;
      bestMatch = rule;
    }
  }

  if (bestMatch && maxScore >= 2) {
    // Avaliar urgência dinâmica se tiver palavras de alarme
    let dynamicUrgency = bestMatch.defaultUrgency;
    if (
      normalized.includes('urgente') || 
      normalized.includes('emergencia') || 
      normalized.includes('perigo') || 
      normalized.includes('fogo') || 
      normalized.includes('inundando') ||
      normalized.includes('derretendo')
    ) {
      dynamicUrgency = 'emergencial';
    }

    return {
      serviceId: bestMatch.serviceId,
      suggestedCategory: bestMatch.suggestedCategory,
      urgency: dynamicUrgency,
      explanation: bestMatch.explanation,
      source: 'fast_dictionary',
      confidence: Math.min(0.98, 0.7 + (maxScore * 0.05)),
    };
  }

  return null;
}

/**
 * Camada 2: Fallback com Google Gemini API via Backend /api/triage
 */
async function classifyWithGeminiApi(query: string): Promise<TriageResult | null> {
  try {
    const res = await fetch('/api/triage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });

    if (!res.ok) {
      return null;
    }

    const data = await res.json();
    if (data && data.serviceId && data.suggestedCategory) {
      return {
        serviceId: data.serviceId,
        suggestedCategory: data.suggestedCategory,
        urgency: data.urgency || 'normal',
        explanation: data.explanation || 'Classificado com inteligência artificial para atendimento predial.',
        source: 'gemini_ai',
        confidence: 0.95,
      };
    }
  } catch (err) {
    console.warn('[AITriage] Chamada Gemini API indisponível, usando fallback inteligente:', err);
  }
  return null;
}

/**
 * Heurística Semântica Resiliente (para garantir que o usuário nunca fique sem resposta)
 */
function resilientFallback(query: string): TriageResult {
  const q = query.toLowerCase();
  
  if (q.includes('agua') || q.includes('vaza') || q.includes('cano') || q.includes('esgoto')) {
    return {
      serviceId: 'srv-hidraulica',
      suggestedCategory: 'Hidráulica & Bombas de Recalque',
      urgency: 'alta',
      explanation: 'Identificamos ocorrência relacionada a água e saneamento com necessidade de estanqueidade.',
      source: 'fast_dictionary',
      confidence: 0.8,
    };
  }

  if (q.includes('luz') || q.includes('fio') || q.includes('energia') || q.includes('choque')) {
    return {
      serviceId: 'srv-eletrica',
      suggestedCategory: 'Elétrica Predial & Quadros QGBT',
      urgency: 'alta',
      explanation: 'Identificamos falha na rede ou componentes elétricos que requer vistoria técnica.',
      source: 'fast_dictionary',
      confidence: 0.8,
    };
  }

  return {
    serviceId: 'srv-civil',
    suggestedCategory: 'Manutenção Predial & Fachada',
    urgency: 'normal',
    explanation: 'Recomendamos inspeção geral de engenharia predial para diagnóstico do local.',
    source: 'fast_dictionary',
    confidence: 0.7,
  };
}

/**
 * Função Principal de Triagem Híbrida:
 * 1. Tenta camada rápida de dicionário local
 * 2. Se não identificar com alta confiança, aciona a IA Gemini API
 * 3. Se a IA estiver offline, aplica fallback semântico
 */
export async function triageBuildingProblem(query: string): Promise<TriageResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new Error('A consulta não pode estar vazia');
  }

  // Camada 1: Dicionário Instantâneo
  const localMatch = classifyLocally(trimmed);
  if (localMatch && localMatch.confidence >= 0.8) {
    return localMatch;
  }

  // Camada 2: Inteligência Artificial Gemini API
  const aiMatch = await classifyWithGeminiApi(trimmed);
  if (aiMatch) {
    return aiMatch;
  }

  // Se localMatch tinha confiança moderada, usa ele antes do fallback genérico
  if (localMatch) {
    return localMatch;
  }

  // Fallback Resiliente
  return resilientFallback(trimmed);
}

// ---------------------------------------------------------------------------
// API do Indispense Fix (Express), compartilhada por:
//   - server.ts                   → servidor local (npm run dev / npm start)
//   - netlify/functions/api.ts    → Netlify Function em produção
// ---------------------------------------------------------------------------
import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { paymentsRouter } from './payments';

const VALID_SERVICE_IDS = ['srv-eletrica', 'srv-hidraulica', 'srv-incendio', 'srv-cftv', 'srv-civil', 'srv-climatizacao', 'srv-elevadores'];
const VALID_URGENCIES = ['baixa', 'normal', 'alta', 'emergencial'];
const MAX_QUERY_LENGTH = 500;

const SYSTEM_PROMPT = `Você é o Engenheiro Especialista em Manutenção Predial e Facilities da plataforma Indispense Fix.
Sua função é receber relatos leigos de síndicos, zeladores e condôminos (ex: "tomada com cheiro de queimado", "água saindo no teto da garagem", "portão travou", "água com cheiro ruim perto do quadro de luz") e classificar com precisão técnica em uma das 7 especialidades oficiais da plataforma:

Categorias permitidas e seus serviceId:
1. serviceId: "srv-eletrica" -> suggestedCategory: "Elétrica Predial & Quadros QGBT"
2. serviceId: "srv-hidraulica" -> suggestedCategory: "Hidráulica & Bombas de Recalque"
3. serviceId: "srv-incendio" -> suggestedCategory: "Segurança Contra Incêndio (AVCB & SPDA)"
4. serviceId: "srv-cftv" -> suggestedCategory: "Automação, Interfonia & CFTV"
5. serviceId: "srv-civil" -> suggestedCategory: "Manutenção Civil & Fachadas"
6. serviceId: "srv-climatizacao" -> suggestedCategory: "Ar-condicionado & Climatização (PMOC)"
7. serviceId: "srv-elevadores" -> suggestedCategory: "Auditoria Independente de Elevadores"

Critérios de Urgência:
- "emergencial": Risco de vida, inundação grave, incêndio, pane total de energia, portão principal aberto desprotegido, pessoas presas.
- "alta": Vazamentos ativos contínuos, bombas paradas, falta de interfonia geral, elevador sem funcionar.
- "normal": Falhas parciais, trocas programadas, reparos preventivos, pintura, ruídos não críticos.
- "baixa": Melhorias estéticas, laudos futuros, pequenos ajustes de rotina.

Responda em formato JSON estrito com:
- serviceId: um dos 7 IDs acima
- suggestedCategory: o nome exato da categoria acima
- urgency: "baixa" | "normal" | "alta" | "emergencial"
- explanation: 1 frase clara e amigável em português explicando tecnicamente ao síndico por que este serviço foi recomendado.`;

let ai: GoogleGenAI | null | undefined;
const getAI = () => {
  if (ai !== undefined) return ai;
  const apiKey = process.env.GEMINI_API_KEY;
  ai = null;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    try {
      ai = new GoogleGenAI({ apiKey });
    } catch (error) {
      console.warn('[API] Falha ao inicializar GoogleGenAI:', error);
    }
  } else {
    console.warn('[API] GEMINI_API_KEY não configurada — a triagem usará apenas o dicionário local.');
  }
  return ai;
};

export const createApi = () => {
  const app = express();
  app.use(express.json({ limit: '20kb' }));

  // 1. Triagem técnica com IA Gemini
  app.post('/api/triage', async (req, res) => {
    try {
      const { query } = req.body ?? {};
      if (!query || typeof query !== 'string' || !query.trim()) {
        return res.status(400).json({ error: 'Parâmetro query é obrigatório' });
      }
      if (query.length > MAX_QUERY_LENGTH) {
        return res.status(400).json({ error: `Descreva o problema em até ${MAX_QUERY_LENGTH} caracteres` });
      }
      const client = getAI();
      if (!client) {
        return res.status(503).json({ error: 'Serviço de IA não configurado no servidor' });
      }

      const response = await client.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Problema reportado pelo síndico/gestor: "${query}"`,
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              serviceId: { type: Type.STRING, description: 'ID do serviço oficial (ex: srv-eletrica, srv-hidraulica, etc)' },
              suggestedCategory: { type: Type.STRING, description: 'Nome da especialidade recomendada' },
              urgency: { type: Type.STRING, enum: ['baixa', 'normal', 'alta', 'emergencial'], description: 'Nível de gravidade' },
              explanation: { type: Type.STRING, description: 'Justificativa técnica em uma frase compreensível' },
            },
            required: ['serviceId', 'suggestedCategory', 'urgency', 'explanation'],
          },
        },
      });

      const text = response.text;
      if (!text) return res.status(500).json({ error: 'Resposta vazia do modelo Gemini' });

      const parsed = JSON.parse(text);
      // Nunca confiar cegamente na saída do modelo: valida antes de devolver ao front
      if (!VALID_SERVICE_IDS.includes(parsed.serviceId) || !VALID_URGENCIES.includes(parsed.urgency)) {
        return res.status(502).json({ error: 'Resposta do modelo fora do formato esperado' });
      }
      return res.json(parsed);
    } catch (error) {
      console.error('[API /api/triage] Erro na triagem com Gemini:', error);
      return res.status(500).json({ error: 'Erro no processamento da triagem' });
    }
  });

  // 2. Indispense Pay — gateway de pagamentos (ambiente de testes)
  app.use(paymentsRouter);

  // 3. Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  return app;
};

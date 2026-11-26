// Netlify Function: toda a API (/api/*) roda aqui em produção.
// O ledger do Indispense Pay fica no Netlify Blobs (banco chave-valor da Netlify).
import serverless from 'serverless-http';
import { connectLambda, getStore } from '@netlify/blobs';
import { createApi } from '../../api';
import { setLedgerStore, type Ledger } from '../../payments';

const KEY = 'ledger';
const ledgerDb = () => getStore({ name: 'indispense-pay', consistency: 'strong' });

setLedgerStore({
  load: async () => (await ledgerDb().get(KEY, { type: 'json' })) as Partial<Ledger> | null,
  save: async (ledger) => { await ledgerDb().setJSON(KEY, ledger); },
});

const app = createApi();
const run = serverless(app, {
  // garante que o Express receba /api/... mesmo se a Netlify passar o caminho interno
  request: (req: { url?: string }) => {
    const prefix = '/.netlify/functions/api';
    if (req.url?.startsWith(prefix)) req.url = '/api' + req.url.slice(prefix.length);
  },
});

export const handler = async (event: any, context: any) => {
  connectLambda(event); // habilita o Netlify Blobs em funções no formato Lambda
  return run(event, context);
};

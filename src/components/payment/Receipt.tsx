import React from 'react';
import { FileText } from 'lucide-react';
import type { GatewayRef } from '../../types';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Comprovante do SÍNDICO: valor total, forma, data, ID, prestador e status — sem taxa. */
export interface ReceiptData {
  gateway: GatewayRef;
  amount: number;
  description: string;
  payer?: string;
  orderId?: string;
  provider?: string;
  /** ex.: "Pago – em custódia", "Liberado ao técnico" */
  status?: string;
}

const methodLabel = (g: GatewayRef) =>
  g.method === 'pix'
    ? 'Pix'
    : `${g.brand ?? 'Cartão'} final ${g.last4}${g.installments > 1 ? ` · ${g.installments}x sem juros` : ' · à vista'}`;

const rows = (d: ReceiptData): Array<[string, string]> => {
  const g = d.gateway;
  return [
    ['Valor total', brl(d.amount)],
    ['Forma de pagamento', methodLabel(g)],
    ['Data e hora', when(g.paidAt)],
    ['Status', d.status ?? 'Pago – em custódia'],
    ...(d.provider ? [['Prestador', d.provider] as [string, string]] : []),
    ...(d.orderId ? [['Pedido', `#${d.orderId.replace('job-', '')}`] as [string, string]] : []),
    ['ID da transação', g.chargeId],
    ...(g.e2eId ? [['ID Pix (E2E)', g.e2eId] as [string, string]] : []),
    ...(g.authorizationCode ? [['Código de autorização', g.authorizationCode] as [string, string]] : []),
    ...(g.nsu ? [['NSU', g.nsu] as [string, string]] : []),
  ];
};

/** Resumo do comprovante dentro da tela */
export const ReceiptSummary: React.FC<{ data: ReceiptData; className?: string }> = ({ data, className = '' }) => (
  <div className={`rounded-xl border border-line text-left ${className}`}>
    <dl className="divide-y divide-line text-sm">
      {rows(data).map(([k, v]) => (
        <div key={k} className="px-4 py-2 flex justify-between gap-4">
          <dt className="text-muted shrink-0">{k}</dt>
          <dd className={`text-ink text-right min-w-0 break-all ${k.startsWith('ID') || k === 'NSU' || k.startsWith('Código') ? 'font-mono text-xs pt-0.5' : ''}`}>{v}</dd>
        </div>
      ))}
    </dl>
    <div className="px-4 py-2.5 border-t border-line">
      <button type="button" onClick={() => printReceipt(data)} className="text-sm font-medium text-brand-ink hover:underline flex items-center gap-1.5 cursor-pointer">
        <FileText className="w-4 h-4" /> Baixar comprovante
      </button>
    </div>
  </div>
);

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Abre o comprovante em uma janela própria pronta para imprimir / salvar em PDF */
export const printReceipt = (d: ReceiptData) => {
  const w = window.open('', '_blank', 'width=480,height=720');
  if (!w) return;
  const body = rows(d).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comprovante ${esc(d.gateway.chargeId)}</title>
<style>
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2937;margin:0;padding:32px;background:#fff}
  .box{max-width:400px;margin:0 auto;border:1px solid #e5e7eb;border-radius:12px;padding:24px}
  h1{font-size:18px;margin:0}
  .sub{color:#6b7280;font-size:13px;margin:4px 0 20px}
  .ok{display:inline-block;background:#ecfdf5;color:#047857;font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;margin-bottom:16px}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th{text-align:left;color:#6b7280;font-weight:400;padding:8px 8px 8px 0;vertical-align:top;white-space:nowrap}
  td{text-align:right;padding:8px 0;word-break:break-all}
  tr+tr th,tr+tr td{border-top:1px solid #f3f4f6}
  .foot{margin-top:20px;font-size:11px;color:#9ca3af;line-height:1.5}
  @media print{body{padding:0}.box{border:0}}
</style></head><body><div class="box">
<h1>Comprovante de pagamento</h1>
<p class="sub">Indispense Fix · ${esc(d.description)}${d.payer ? `<br>${esc(d.payer)}` : ''}</p>
<span class="ok">${esc(d.status ?? 'Pagamento aprovado · em custódia')}</span>
<table>${body}</table>
<p class="foot">O valor fica em custódia e só é liberado ao prestador depois que o serviço for aprovado.<br>Processado por Indispense Pay — ambiente de testes, sem cobrança real.</p>
</div><script>window.onload=function(){setTimeout(function(){window.print()},300)}</script></body></html>`);
  w.document.close();
};

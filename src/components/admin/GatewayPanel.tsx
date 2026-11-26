import React, { useEffect, useState } from 'react';
import { RefreshCw, ChevronDown, Webhook, Server, WifiOff } from 'lucide-react';
import { payClient, getPayMode } from '../../lib/payClient';
import {
  type Charge, type WebhookEvent, type BalanceSummary, type ChargeStatus, type SettlementStatus,
  BRAND_LABEL, fromCents, PUBLISHABLE_KEY,
} from '../../lib/gateway-core';
import type { ContractJob } from '../../types';

const brl = (cents: number) => fromCents(cents).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

const CHARGE_STATUS: Record<ChargeStatus, { label: string; cls: string }> = {
  pending: { label: 'Aguardando', cls: 'bg-subtle text-ink-soft border-line' },
  requires_action: { label: 'Verificação 3DS', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
  paid: { label: 'Aprovado', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  failed: { label: 'Recusado', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  expired: { label: 'Expirado', cls: 'bg-subtle text-muted border-line' },
};

const SETTLEMENT: Record<SettlementStatus, string> = {
  held: 'Em custódia',
  disputed: 'Em contestação',
  released: 'Liberado ao prestador',
  partial: 'Reembolso parcial',
  refunded: 'Estornado',
  paid_out: 'Transferido ao prestador',
};

const EVENT_LABEL: Record<string, string> = {
  'charge.created': 'Cobrança criada',
  'charge.requires_action': 'Aguardando verificação do banco',
  'charge.paid': 'Pagamento aprovado',
  'charge.failed': 'Pagamento recusado',
  'charge.expired': 'Pix expirado',
  'charge.dispute.opened': 'Contestação aberta',
  'transfer.released': 'Valor liberado ao prestador',
  'charge.refunded': 'Estorno ao condomínio',
  'payout.paid': 'Transferência ao prestador',
};

const methodLabel = (c: Charge) =>
  c.method === 'pix'
    ? 'Pix'
    : `${BRAND_LABEL[c.card?.brand ?? 'unknown']} •••• ${c.card?.last4 ?? ''}${c.installments > 1 ? ` · ${c.installments}x` : ''}`;

export const GatewayPanel: React.FC<{ jobs: ContractJob[] }> = ({ jobs }) => {
  const [charges, setCharges] = useState<Charge[]>([]);
  const [events, setEvents] = useState<WebhookEvent[]>([]);
  const [balance, setBalance] = useState<BalanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [openEvent, setOpenEvent] = useState<string | null>(null);
  const [mode, setMode] = useState(getPayMode());

  const load = async () => {
    const [c, e, b] = await Promise.all([payClient.listCharges(100), payClient.listEvents(60), payClient.balance()]);
    setCharges(c);
    setEvents(e);
    setBalance(b);
    setMode(getPayMode());
    setLoading(false);
  };

  useEffect(() => {
    void load();
    const t = window.setInterval(load, 3000);
    return () => window.clearInterval(t);
  }, []);

  const jobTitle = (ref?: string) => (ref ? jobs.find(j => j.id === ref)?.title : undefined);
  const card = 'bg-surface rounded-2xl p-5 sm:p-6 border border-line shadow-xs';

  const kpis = [
    { label: 'Em custódia', value: balance?.held ?? 0, hint: 'Pago e aguardando aprovação' },
    { label: 'Repassado a prestadores', value: balance?.released ?? 0, hint: 'Líquido após a taxa' },
    { label: 'Receita da plataforma', value: balance?.platformRevenue ?? 0, hint: 'Taxa de 12% sobre liberados' },
    { label: 'Estornado', value: balance?.refunded ?? 0, hint: 'Devolvido a condomínios' },
  ];

  return (
    <div className="space-y-6">
      <div className={`${card} flex flex-col lg:flex-row lg:items-center justify-between gap-4`}>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base font-semibold text-ink">Indispense Pay</h3>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">Ambiente de testes</span>
          </div>
          <p className="text-sm text-muted mt-1">Cobranças Pix e cartão, custódia, repasses e webhooks assinados. Nenhum valor real é movimentado.</p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
          <span className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 ${mode === 'server' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
            {mode === 'server' ? <Server className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {mode === 'server' ? 'API conectada · /api/pay/v1' : 'Contingência local (servidor indisponível)'}
          </span>
          <span className="px-2.5 py-1.5 rounded-lg border border-line bg-subtle text-muted font-mono truncate max-w-[260px]" title="Chave pública de testes">
            {PUBLISHABLE_KEY.slice(0, 16)}…
          </span>
          <button type="button" onClick={() => void load()} className="px-2.5 py-1.5 rounded-lg border border-line bg-surface hover:bg-subtle text-ink-soft flex items-center gap-1.5 cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5" /> Atualizar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpis.map(k => (
          <div key={k.label} className={card}>
            <span className="text-sm text-muted">{k.label}</span>
            <p className="text-2xl font-semibold text-ink tabular-nums mt-1">{brl(k.value)}</p>
            <p className="text-xs text-muted mt-1">{k.hint}</p>
          </div>
        ))}
      </div>

      <div className={`${card} space-y-4`}>
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-line">
          <div>
            <h3 className="text-base font-semibold text-ink">Transações</h3>
            <p className="text-sm text-muted">{balance ? `${balance.paidCount} aprovada(s) · volume ${brl(balance.volume)}` : 'Carregando…'}</p>
          </div>
        </div>
        <div className="overflow-x-auto -mx-5 sm:mx-0">
          <table className="w-full text-left text-sm min-w-[860px]">
            <thead className="bg-subtle text-muted text-xs">
              <tr>
                <th className="p-3 font-medium">Transação</th>
                <th className="p-3 font-medium">Data</th>
                <th className="p-3 font-medium">Pedido</th>
                <th className="p-3 font-medium">Forma</th>
                <th className="p-3 font-medium text-right">Valor</th>
                <th className="p-3 font-medium">Pagamento</th>
                <th className="p-3 font-medium">Custódia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {charges.map(c => {
                const s = CHARGE_STATUS[c.status];
                return (
                  <tr key={c.id} className="hover:bg-subtle transition-colors align-top">
                    <td className="p-3 font-mono text-xs text-ink-soft">{c.id}</td>
                    <td className="p-3 text-muted whitespace-nowrap">{when(c.createdAt)}</td>
                    <td className="p-3 min-w-[160px]">
                      <span className="text-ink block truncate max-w-[220px]">{jobTitle(c.reference) ?? c.description}</span>
                      {c.reference?.startsWith('job-') && <span className="text-xs text-muted font-mono">#{c.reference.replace('job-', '')}</span>}
                    </td>
                    <td className="p-3 text-ink-soft whitespace-nowrap">{methodLabel(c)}</td>
                    <td className="p-3 text-ink tabular-nums text-right whitespace-nowrap">{brl(c.amount)}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap ${s.cls}`}>{s.label}</span>
                      {c.failure && <span className="block text-xs text-rose-600 mt-1 font-mono">{c.failure.code}</span>}
                    </td>
                    <td className="p-3 text-xs text-ink-soft whitespace-nowrap">{c.status === 'paid' ? SETTLEMENT[c.settlement.status] : '—'}</td>
                  </tr>
                );
              })}
              {!loading && charges.length === 0 && (
                <tr><td colSpan={7} className="p-8 text-center text-sm text-muted">Nenhuma transação ainda. Faça um pedido como síndico para ver a cobrança aparecer aqui.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className={`${card} space-y-4`}>
        <div className="pb-3 border-b border-line">
          <h3 className="text-base font-semibold text-ink flex items-center gap-2"><Webhook className="w-4 h-4 text-muted" /> Webhooks</h3>
          <p className="text-sm text-muted">Cada mudança de status é enviada assinada (HMAC-SHA256) para <span className="font-mono text-xs">/api/webhooks/indispense-pay</span>, que confere a assinatura.</p>
        </div>
        <ul className="divide-y divide-line">
          {events.map(e => {
            const open = openEvent === e.id;
            return (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => setOpenEvent(open ? null : e.id)}
                  aria-expanded={open}
                  className="w-full py-2.5 flex items-center gap-3 text-left cursor-pointer group"
                >
                  <span className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold ${e.delivery.status === 200 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                    {e.delivery.status}
                  </span>
                  <span className="font-mono text-xs text-ink w-48 shrink-0 truncate">{e.type}</span>
                  <span className="text-sm text-ink-soft flex-1 min-w-0 truncate hidden sm:block">{EVENT_LABEL[e.type] ?? e.type}</span>
                  <span className="text-xs text-muted whitespace-nowrap">{when(e.createdAt)}</span>
                  <ChevronDown className={`w-4 h-4 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="pb-3 space-y-2 anim-fade">
                    <p className="text-xs text-muted">
                      <span className="font-mono">Indispense-Signature: </span>
                      <span className="font-mono text-ink-soft break-all">{e.signature}</span>
                    </p>
                    <pre className="text-xs font-mono bg-subtle border border-line rounded-lg p-3 overflow-x-auto text-ink-soft">
{JSON.stringify({ id: e.id, type: e.type, created_at: e.createdAt, data: e.data }, null, 2)}
                    </pre>
                    <p className="text-xs text-muted">Entregue em {e.delivery.ms} ms · {e.delivery.url}</p>
                  </div>
                )}
              </li>
            );
          })}
          {!loading && events.length === 0 && <li className="py-6 text-center text-sm text-muted">Nenhum evento ainda.</li>}
        </ul>
      </div>
    </div>
  );
};

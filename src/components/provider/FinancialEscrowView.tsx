import React, { useEffect, useState } from 'react';
import { useApp, formatBRL } from '../../context/AppContext';
import { ContractJob } from '../../types';
import { Lock, Wallet, CheckCircle2, ArrowUpRight, X } from 'lucide-react';
import { providerWallet, PLATFORM_FEE_RATE, isHeld } from '../../lib/escrow';
import { EscrowBadge } from '../escrow/EscrowPanels';
import { AnimatedCheck, CountUp } from '../common/motion';
import { Portal } from '../common/Portal';

/** Os três "baldes" da carteira do técnico */
export const ProviderWalletCards: React.FC<{ jobs: ContractJob[]; onWithdraw?: () => void }> = ({ jobs, onWithdraw }) => {
  const w = providerWallet(jobs);
  const held = jobs.filter(j => isHeld(j.escrowPayment.status)).length;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-line rounded-2xl overflow-hidden border border-line">
      <div className="bg-surface p-5">
        <p className="text-sm text-muted flex items-center gap-1.5"><Lock className="w-4 h-4 text-sky-600" /> A receber (em custódia)</p>
        <p className="text-2xl font-bold text-ink mt-1"><CountUp to={w.toReceive} decimals={2} prefix="R$ " duration={0.8} /></p>
        <p className="text-xs text-faint mt-0.5">{held} serviço(s) aguardando aprovação do síndico</p>
      </div>
      <div className="bg-surface p-5">
        <p className="text-sm text-muted flex items-center gap-1.5"><Wallet className="w-4 h-4 text-emerald-600" /> Disponível</p>
        <p className="text-2xl font-bold text-emerald-700 mt-1"><CountUp to={w.available} decimals={2} prefix="R$ " duration={0.8} /></p>
        {onWithdraw ? (
          <button
            onClick={onWithdraw}
            disabled={w.available <= 0}
            className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <ArrowUpRight className="w-3.5 h-3.5" /> Transferir para minha conta
          </button>
        ) : (
          <p className="text-xs text-faint mt-0.5">Liberado pelos síndicos</p>
        )}
      </div>
      <div className="bg-surface p-5">
        <p className="text-sm text-muted flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-muted" /> Já recebido</p>
        <p className="text-2xl font-bold text-ink mt-1"><CountUp to={w.received} decimals={2} prefix="R$ " duration={0.8} /></p>
        <p className="text-xs text-faint mt-0.5">Transferido para sua conta</p>
      </div>
    </div>
  );
};

export const FinancialEscrowView: React.FC = () => {
  const { currentUser, jobs, withdrawProviderBalance } = useApp();
  const providerId = currentUser?.id ?? '';
  const providerJobs = jobs.filter(j => j.providerId === providerId);
  const available = providerWallet(providerJobs).available;

  const [modal, setModal] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [pixKey, setPixKey] = useState(currentUser?.email || '');

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setModal(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal]);

  const confirm = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = available;
    withdrawProviderBalance(providerId);
    setDone(amount);
    window.setTimeout(() => { setDone(null); setModal(false); }, 2200);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-ink">Carteira</h2>
        <p className="text-sm text-muted mt-0.5">
          O condomínio paga antes do serviço e o valor fica guardado pela Indispense Fix. Quando o síndico aprova, ele fica disponível para você.
        </p>
      </div>

      <ProviderWalletCards jobs={providerJobs} onWithdraw={() => setModal(true)} />

      <div className="bg-surface rounded-xl border border-line overflow-hidden">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink">Extrato por serviço</h3>
          <span className="text-xs text-muted">Taxa da plataforma: {Math.round(PLATFORM_FEE_RATE * 100)}%</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-subtle text-muted text-xs border-b border-line">
              <tr>
                <th className="p-3 font-medium">Serviço</th>
                <th className="p-3 font-medium">Pago pelo condomínio</th>
                <th className="p-3 font-medium">Taxa</th>
                <th className="p-3 font-medium">Você recebe</th>
                <th className="p-3 font-medium">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {providerJobs.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-muted">Nenhuma movimentação ainda.</td></tr>
              ) : providerJobs.map(job => {
                const p = job.escrowPayment;
                const net = p.status === 'reembolsado_parcial' ? (p.releasedNet ?? 0) : p.status === 'estornado' ? 0 : p.providerNet;
                // no reembolso a taxa incide só sobre o que ficou com o técnico
                const fee = p.status === 'reembolsado_parcial'
                  ? Math.round((p.amount - (p.refundedAmount ?? 0) - net) * 100) / 100
                  : p.status === 'estornado' ? 0 : p.platformFee;
                return (
                  <tr key={job.id} className="hover:bg-subtle/60 transition-colors">
                    <td className="p-3 min-w-[200px]">
                      <div className="text-ink font-medium">{job.title}</div>
                      <div className="text-xs text-muted">{job.condoName}</div>
                    </td>
                    <td className="p-3 text-ink-soft tabular-nums whitespace-nowrap">{formatBRL(p.amount)}</td>
                    <td className="p-3 text-muted tabular-nums whitespace-nowrap">− {formatBRL(fee)}</td>
                    <td className="p-3 font-semibold text-ink tabular-nums whitespace-nowrap">{formatBRL(net)}</td>
                    <td className="p-3 whitespace-nowrap">
                      <EscrowBadge job={job} short />
                      {p.withdrawnAt && <span className="block text-xs text-faint mt-1">Transferido</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <Portal>
        <div className="fixed inset-0 z-50 bg-gray-900/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4 anim-fade" onMouseDown={e => { if (e.target === e.currentTarget) setModal(false); }}>
          <div role="dialog" aria-modal="true" className="bg-surface w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl border border-line anim-pop">
            {done !== null ? (
              <div className="p-8 text-center space-y-3" role="status">
                <div className="flex justify-center"><AnimatedCheck /></div>
                <h3 className="text-lg font-semibold text-ink">Transferência feita</h3>
                <p className="text-sm text-muted">{formatBRL(done)} enviados para {pixKey}.</p>
                <p className="text-xs text-faint">Demonstração: nenhuma transferência real é feita.</p>
              </div>
            ) : (
              <form onSubmit={confirm}>
                <div className="px-6 pt-5 pb-4 border-b border-line flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-ink">Transferir para minha conta</h3>
                  <button type="button" onClick={() => setModal(false)} aria-label="Fechar" className="p-2 -m-1 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="px-6 py-5 space-y-4">
                  <div className="p-3 bg-subtle rounded-lg text-sm flex justify-between">
                    <span className="text-muted">Valor disponível</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">{formatBRL(available)}</span>
                  </div>
                  <label className="block">
                    <span className="text-sm font-medium text-ink-soft">Chave Pix</span>
                    <input
                      required
                      value={pixKey}
                      onChange={e => setPixKey(e.target.value)}
                      placeholder="CNPJ, e-mail ou telefone"
                      className="mt-1.5 w-full px-3 py-2.5 text-sm bg-surface border border-line rounded-lg focus:outline-none focus:border-brand text-ink"
                    />
                  </label>
                </div>
                <div className="px-6 py-4 border-t border-line flex justify-end gap-2">
                  <button type="button" onClick={() => setModal(false)} className="px-4 py-2.5 text-sm font-medium text-muted hover:text-ink rounded-lg cursor-pointer">Cancelar</button>
                  <button type="submit" disabled={available <= 0} className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-lg cursor-pointer">
                    Transferir {formatBRL(available)}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
        </Portal>
      )}
    </div>
  );
};

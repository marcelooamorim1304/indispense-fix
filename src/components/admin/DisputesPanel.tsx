import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { ArrowLeft, AlertTriangle, FileText, Camera, Clock, Scale, Unlock, Undo2, CheckCircle2 } from 'lucide-react';
import { useApp, formatBRL } from '../../context/AppContext';
import type { ContractJob } from '../../types';
import { disputeDeadline } from '../escrow/EscrowPanels';
import { formatDateTime } from '../../lib/escrow';

type Outcome = 'liberar' | 'parcial' | 'total';

const RESOLUTION_LABEL: Record<Outcome, string> = {
  liberar: 'Liberado ao técnico',
  parcial: 'Reembolso parcial',
  total: 'Reembolso total',
};
const AUDIT_LABEL: Record<string, string> = {
  aberta: 'Contestação aberta pelo síndico',
  liberado: 'Decisão: liberar ao técnico',
  reembolso_parcial: 'Decisão: reembolso parcial',
  reembolso_total: 'Decisão: reembolso total',
};

/** contagem para o badge do menu */
export const openDisputeCount = (jobs: ContractJob[]) => jobs.filter(j => j.escrowPayment.status === 'em_contestacao').length;

// ================================== lista ==================================
export const DisputesPanel: React.FC = () => {
  const { jobs } = useApp();
  const [openId, setOpenId] = useState<string | null>(null);
  const withDispute = jobs.filter(j => j.dispute);
  const open = withDispute.filter(j => j.escrowPayment.status === 'em_contestacao');
  const closed = withDispute.filter(j => j.escrowPayment.status !== 'em_contestacao');
  const selected = jobs.find(j => j.id === openId);
  if (selected) return <DisputeDetail job={selected} onBack={() => setOpenId(null)} />;

  const Row: React.FC<{ j: ContractJob }> = ({ j }) => {
    const d = j.dispute!;
    const late = !d.resolution && disputeDeadline(d.openedAt).getTime() < Date.now();
    return (
      <li>
        <button type="button" onClick={() => setOpenId(j.id)} className="w-full py-3.5 flex items-center gap-3 text-left hover:bg-subtle/70 -mx-2 px-2 rounded-lg transition-colors cursor-pointer">
          <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${d.resolution ? 'bg-subtle text-muted' : 'bg-amber-100 text-amber-700'}`}>
            {d.resolution ? <Scale className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          </span>
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono text-muted">#{j.id}</span>
              <span className="text-sm font-semibold text-ink truncate">{j.title}</span>
              {d.resolution
                ? <span className="px-2 py-0.5 rounded-md text-xs font-medium border bg-subtle text-ink-soft border-line">{RESOLUTION_LABEL[d.resolution]}</span>
                : <span className="px-2 py-0.5 rounded-md text-xs font-semibold border bg-amber-50 text-amber-800 border-amber-300">Em contestação</span>}
            </span>
            <span className="block text-xs text-muted truncate mt-0.5">
              {j.condoName} × {j.providerName} · {formatBRL(j.escrowPayment.amount)} · “{d.reason}”
            </span>
          </span>
          <span className={`hidden sm:block text-xs whitespace-nowrap ${late ? 'text-rose-600 font-semibold' : 'text-muted'}`}>
            {d.resolution ? `decidida ${formatDateTime(d.resolvedAt!)}` : `prazo ${disputeDeadline(d.openedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="bg-surface rounded-2xl border border-line shadow-xs p-5 sm:p-6 space-y-5">
      <div className="pb-3 border-b border-line">
        <h3 className="text-base font-semibold text-ink">Contestações</h3>
        <p className="text-sm text-muted">Analise o relato do síndico e o laudo do técnico e decida. O valor fica retido até a decisão.</p>
      </div>
      <section>
        <h4 className="text-sm font-semibold text-ink mb-1">Abertas ({open.length})</h4>
        {open.length ? <ul className="divide-y divide-line">{open.map(j => <Row key={j.id} j={j} />)}</ul>
          : <p className="py-6 text-sm text-muted text-center">Nenhuma contestação aberta.</p>}
      </section>
      {closed.length > 0 && (
        <section>
          <h4 className="text-sm font-semibold text-ink mb-1">Resolvidas ({closed.length})</h4>
          <ul className="divide-y divide-line">{closed.map(j => <Row key={j.id} j={j} />)}</ul>
        </section>
      )}
    </div>
  );
};

// ================================ detalhe ================================
const Box: React.FC<{ title: string; icon: React.ElementType; children: React.ReactNode }> = ({ title, icon: Icon, children }) => (
  <section className="bg-surface rounded-2xl border border-line p-5">
    <h4 className="text-sm font-semibold text-ink flex items-center gap-2 mb-3"><Icon className="w-4 h-4 text-muted" /> {title}</h4>
    {children}
  </section>
);

const DisputeDetail: React.FC<{ job: ContractJob; onBack: () => void }> = ({ job, onBack }) => {
  const { resolveDispute, setTrackedJobId } = useApp();
  const d = job.dispute!;
  const p = job.escrowPayment;
  const isOpen = p.status === 'em_contestacao';
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [mode, setMode] = useState<'percent' | 'valor'>('percent');
  const [partial, setPartial] = useState('50');
  const [justification, setJustification] = useState('');
  const [error, setError] = useState('');

  const partialAmount = (() => {
    const n = Number(partial.replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return 0;
    return mode === 'percent' ? Math.round(p.amount * n) / 100 : Math.round(n * 100) / 100;
  })();

  const confirm = () => {
    if (!outcome) return;
    if (outcome === 'parcial' && !(partialAmount > 0 && partialAmount < p.amount)) {
      return setError(`O reembolso parcial precisa ser maior que zero e menor que ${formatBRL(p.amount)}.`);
    }
    if (justification.trim().length < 15) return setError('Escreva a justificativa da decisão (mínimo 15 caracteres). Ela vai para o síndico, o técnico e a auditoria.');
    setTrackedJobId(job.id);
    resolveDispute(job.id, outcome, { refundAmount: outcome === 'parcial' ? partialAmount : undefined, justification: justification.trim() });
    toast.success('Contestação resolvida', { description: `${RESOLUTION_LABEL[outcome]} · síndico e técnico notificados.` });
    setOutcome(null);
  };

  const options: Array<{ id: Outcome; label: string; hint: string; Icon: React.ElementType; tone: string }> = [
    { id: 'liberar', label: 'Liberar ao técnico', hint: `${formatBRL(p.amount)} liberados ao prestador`, Icon: Unlock, tone: 'emerald' },
    { id: 'parcial', label: 'Reembolso parcial', hint: 'Parte volta ao condomínio, o restante vai ao técnico', Icon: Scale, tone: 'amber' },
    { id: 'total', label: 'Reembolso total', hint: `${formatBRL(p.amount)} devolvidos ao condomínio`, Icon: Undo2, tone: 'rose' },
  ];

  return (
    <div className="space-y-5">
      <div className="bg-surface rounded-2xl border border-line p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
        <button type="button" onClick={onBack} aria-label="Voltar para as contestações" className="self-start p-2 rounded-lg border border-line hover:bg-subtle cursor-pointer"><ArrowLeft className="w-4 h-4" /></button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-mono text-muted">#{job.id}</span>
            <h3 className="text-lg font-semibold text-ink">{job.title}</h3>
            {isOpen
              ? <span className="px-2 py-0.5 rounded-md text-xs font-semibold border bg-amber-50 text-amber-800 border-amber-300">Em contestação</span>
              : <span className="px-2 py-0.5 rounded-md text-xs font-medium border bg-subtle text-ink-soft border-line">{RESOLUTION_LABEL[d.resolution!]}</span>}
          </div>
          <p className="text-sm text-muted">{job.condoName} × {job.providerName} · {formatBRL(p.amount)} retidos</p>
        </div>
        {isOpen && (
          <p className="text-xs text-muted flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> Prazo: {disputeDeadline(d.openedAt).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</p>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Box title="Relato do síndico" icon={AlertTriangle}>
          <dl className="text-sm space-y-2">
            <div><dt className="text-xs text-muted">Motivo</dt><dd className="text-ink font-medium">{d.reason}</dd></div>
            <div><dt className="text-xs text-muted">Descrição</dt><dd className="text-ink-soft">{d.description}</dd></div>
            <div><dt className="text-xs text-muted">Aberta em</dt><dd className="text-ink-soft">{formatDateTime(d.openedAt)}</dd></div>
            <div>
              <dt className="text-xs text-muted">Fotos</dt>
              <dd>{d.photo
                ? <span className="inline-flex items-center gap-1.5 text-xs bg-subtle border border-line rounded-md px-2 py-1 text-ink-soft"><Camera className="w-3.5 h-3.5" /> {d.photo}</span>
                : <span className="text-xs text-muted">Nenhuma foto anexada</span>}</dd>
            </div>
          </dl>
        </Box>
        <Box title="Laudo do técnico" icon={FileText}>
          <p className="text-sm text-ink-soft">{job.completionNotes || 'O técnico não enviou observações.'}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(job.completionProofPhotos ?? []).map(f => (
              <span key={f} className="inline-flex items-center gap-1.5 text-xs bg-subtle border border-line rounded-md px-2 py-1 text-ink-soft"><FileText className="w-3.5 h-3.5" /> {f}</span>
            ))}
            {!job.completionProofPhotos?.length && <span className="text-xs text-muted">Sem anexos</span>}
          </div>
          <p className="mt-3 text-xs text-muted">Pagamento: {formatBRL(p.amount)} · {p.gateway?.method === 'card' ? `${p.gateway.brand} final ${p.gateway.last4}` : 'Pix'} · pago {p.paidAt ? formatDateTime(p.paidAt) : '—'}</p>
        </Box>
      </div>

      {isOpen ? (
        <section className="bg-surface rounded-2xl border border-line p-5 space-y-4">
          <h4 className="text-sm font-semibold text-ink flex items-center gap-2"><Scale className="w-4 h-4 text-muted" /> Decisão da mediação</h4>
          <div className="grid sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Decisão">
            {options.map(o => (
              <button key={o.id} type="button" role="radio" aria-checked={outcome === o.id} onClick={() => { setOutcome(o.id); setError(''); }}
                className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${outcome === o.id ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line hover:border-line-strong'}`}>
                <span className="flex items-center gap-2 text-sm font-semibold text-ink"><o.Icon className="w-4 h-4 text-muted" /> {o.label}</span>
                <span className="block text-xs text-muted mt-0.5">{o.hint}</span>
              </button>
            ))}
          </div>

          <AnimatePresence initial={false}>
            {outcome && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="space-y-4 overflow-hidden">
                {outcome === 'parcial' && (
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex rounded-lg border border-line overflow-hidden text-sm">
                      {(['percent', 'valor'] as const).map(m => (
                        <button key={m} type="button" onClick={() => { setMode(m); setPartial(m === 'percent' ? '50' : String(Math.round(p.amount / 2))); }}
                          className={`px-3 py-2 cursor-pointer ${mode === m ? 'bg-ink text-white' : 'bg-surface text-ink-soft hover:bg-subtle'}`}>
                          {m === 'percent' ? '%' : 'R$'}
                        </button>
                      ))}
                    </div>
                    <label className="block">
                      <span className="text-xs text-muted">{mode === 'percent' ? 'Percentual devolvido' : 'Valor devolvido'}</span>
                      <input inputMode="decimal" value={partial} onChange={e => { setPartial(e.target.value.replace(/[^\d,.]/g, '')); setError(''); }}
                        className="mt-1 block w-32 px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:border-brand tabular-nums" aria-label="Valor do reembolso parcial" />
                    </label>
                    <p className="text-sm text-ink-soft pb-2">
                      {formatBRL(partialAmount)} ao condomínio · {formatBRL(Math.max(0, p.amount - partialAmount))} ao técnico (antes da taxa)
                    </p>
                  </div>
                )}
                <label className="block">
                  <span className="text-sm font-semibold text-ink-soft">Justificativa <span className="text-rose-600">*</span></span>
                  <textarea rows={3} value={justification} aria-invalid={!!error} onChange={e => { setJustification(e.target.value); setError(''); }}
                    className="mt-1.5 w-full px-3 py-2.5 text-sm bg-surface border border-line rounded-lg focus:outline-none focus:border-brand"
                    placeholder="Ex.: fotos do síndico mostram o vazamento no mesmo ponto; o laudo não cobre a prumada." />
                </label>
                {error && <p role="alert" className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> {error}</p>}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setOutcome(null)} className="px-4 py-2.5 text-sm text-muted hover:text-ink rounded-lg cursor-pointer">Cancelar</button>
                  <button type="button" onClick={confirm} className="px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-semibold cursor-pointer">
                    Confirmar decisão
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      ) : (
        <section className="bg-surface rounded-2xl border border-line p-5">
          <h4 className="text-sm font-semibold text-ink flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> {RESOLUTION_LABEL[d.resolution!]}</h4>
          <p className="text-sm text-ink-soft mt-1">
            {d.resolution === 'parcial' ? `${formatBRL(d.refundAmount ?? p.refundedAmount ?? 0)} devolvidos ao condomínio.` : d.resolution === 'total' ? `${formatBRL(p.amount)} devolvidos ao condomínio.` : `${formatBRL(p.amount)} liberados ao técnico.`}
          </p>
          {d.justification && <p className="text-sm text-muted mt-1">“{d.justification}” — {d.decidedBy}</p>}
        </section>
      )}

      <Box title="Histórico (auditoria)" icon={Clock}>
        <ol className="space-y-3">
          {[...(d.audit ?? [{ at: d.openedAt, by: job.contractorName, action: 'aberta' as const, note: d.reason }])].reverse().map((e, i) => (
            <li key={i} className="text-sm">
              <span className="font-medium text-ink">{AUDIT_LABEL[e.action] ?? e.action}</span>
              <span className="block text-xs text-muted">{e.by} · {formatDateTime(e.at)}</span>
              {e.note && <span className="block text-xs text-ink-soft mt-0.5">“{e.note}”</span>}
            </li>
          ))}
        </ol>
      </Box>
    </div>
  );
};

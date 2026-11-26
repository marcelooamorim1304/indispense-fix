import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Clock, FileSearch, ShieldCheck, AlertTriangle, XCircle, RefreshCw, BellOff } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ProviderUser, ProviderVerification } from '../../types';
import { STATUS_META, specialtyLabel } from '../../lib/verification';
import { ProviderOnboarding } from '../onboarding/ProviderOnboarding';
import { Portal } from '../common/Portal';

const when = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

/** data limite: +2 dias úteis */
const deadline = (iso: string) => {
  const d = new Date(iso);
  let added = 0;
  while (added < 2) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) added++;
  }
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
};

const ITEM_STEP: Array<[RegExp, number]> = [[/Documento/i, 2], [/Selfie|biometria/i, 3], [/Certificad|Portf/i, 4], [/endere|antecedentes|recebimento/i, 5]];

const ACTION_LABEL: Record<string, string> = {
  enviado: 'Cadastro enviado',
  analise_iniciada: 'Análise iniciada',
  aprovado: 'Cadastro aprovado',
  reprovado: 'Cadastro reprovado',
  ajuste_solicitado: 'Ajuste solicitado',
  reenviado: 'Documentos reenviados',
};

export const VerificationStatusView: React.FC<{ provider: ProviderUser }> = ({ provider }) => {
  const { verifications } = useApp();
  const [resubmitting, setResubmitting] = useState(false);
  const v: ProviderVerification | undefined =
    verifications.find(x => x.id === provider.verificationId) ?? verifications.find(x => x.providerId === provider.id);
  if (!v) return null;

  const status = v.status;
  const startedAt = [...v.audit].reverse().find(e => e.action === 'analise_iniciada')?.at;
  const steps = [
    { label: 'Enviado', at: v.submittedAt, done: true },
    { label: 'Em análise', at: startedAt, done: status !== 'pendente' },
    {
      label: status === 'reprovado' ? 'Reprovado' : status === 'ajuste' ? 'Ajuste pedido' : 'Aprovado',
      at: status === 'aprovado' || status === 'reprovado' || status === 'ajuste' ? v.updatedAt : undefined,
      done: status === 'aprovado' || status === 'reprovado' || status === 'ajuste',
    },
  ];
  const current = steps.findIndex(s => !s.done);

  const head =
    status === 'ajuste'
      ? { Icon: AlertTriangle, tone: 'text-purple-700 bg-purple-50', title: 'Precisamos de um ajuste', text: 'O analista pediu para você reenviar alguns documentos.' }
      : status === 'reprovado'
        ? { Icon: XCircle, tone: 'text-rose-700 bg-rose-50', title: 'Cadastro não aprovado', text: 'Infelizmente seu cadastro não foi aprovado desta vez.' }
        : { Icon: FileSearch, tone: 'text-sky-700 bg-sky-50', title: 'Cadastro em análise', text: `Prazo estimado: até 2 dias úteis (${deadline(v.submittedAt)}).` };

  const startStep = (() => {
    const first = v.decision?.items?.[0] ?? '';
    return ITEM_STEP.find(([re]) => re.test(first))?.[1] ?? 2;
  })();

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-surface rounded-2xl border border-line p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${head.tone}`}><head.Icon className="w-6 h-6" /></span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-ink">{head.title}</h1>
              <span className={`text-xs font-medium px-2 py-0.5 rounded-md border ${STATUS_META[status].cls}`}>{STATUS_META[status].label}</span>
            </div>
            <p className="text-sm text-muted mt-1">{head.text}</p>
          </div>
        </div>

        {/* linha do tempo */}
        <ol className="mt-8 grid grid-cols-3 relative" aria-label="Andamento do cadastro">
          <li className="absolute left-[16.6%] right-[16.6%] top-4 h-0.5 bg-line list-none" aria-hidden="true">
            <motion.div className="h-full bg-emerald-500" initial={{ width: 0 }} animate={{ width: `${(Math.max(0, (current === -1 ? 3 : current) - 1) / 2) * 100}%` }} transition={{ duration: 0.8 }} />
          </li>
          {steps.map((s, i) => {
            const isCurrent = i === current;
            const bad = i === 2 && s.done && status !== 'aprovado';
            return (
              <li key={s.label} className="relative flex flex-col items-center text-center px-1" aria-current={isCurrent ? 'step' : undefined}>
                <span className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
                  bad ? 'bg-amber-500 text-white' : s.done ? 'bg-emerald-500 text-white' : isCurrent ? 'bg-surface border-2 border-sky-500 text-sky-700' : 'bg-surface border border-line text-faint'
                }`}>
                  {isCurrent && <span className="absolute inset-0 rounded-full bg-sky-400/30 animate-ping" />}
                  {s.done ? (bad ? '!' : <Check className="w-4 h-4" />) : i + 1}
                </span>
                <span className={`mt-2 text-sm font-medium ${s.done || isCurrent ? 'text-ink' : 'text-faint'}`}>{s.label}</span>
                <span className="text-xs text-muted">{s.at ? when(s.at) : isCurrent ? 'agora' : ''}</span>
              </li>
            );
          })}
        </ol>

        {(status === 'pendente' || status === 'em_analise') && (
          <p className="mt-8 rounded-xl bg-subtle border border-line px-4 py-3 text-sm text-ink-soft flex items-start gap-2.5">
            <BellOff className="w-4 h-4 text-muted mt-0.5 shrink-0" />
            Enquanto o cadastro está em análise você ainda não recebe chamados. Avisaremos por aqui assim que for aprovado.
          </p>
        )}

        {status === 'ajuste' && (
          <div className="mt-8 rounded-xl border border-purple-200 bg-purple-50 p-4 space-y-3">
            <p className="text-sm font-semibold text-purple-900">Reenvie: {v.decision?.items?.join(', ')}</p>
            {v.decision?.message && <p className="text-sm text-purple-900">“{v.decision.message}”</p>}
            <button type="button" onClick={() => setResubmitting(true)} className="px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer">
              <RefreshCw className="w-4 h-4" /> Reenviar documentos
            </button>
          </div>
        )}

        {status === 'reprovado' && (
          <div className="mt-8 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            <p className="font-semibold">Motivo informado pelo analista</p>
            <p className="mt-1">{v.decision?.reason}</p>
            <p className="mt-3 text-rose-800/80">Dúvidas? Fale com o suporte pela Central de ajuda.</p>
          </div>
        )}
      </motion.section>

      <section className="grid sm:grid-cols-2 gap-4">
        <div className="bg-surface rounded-2xl border border-line p-5">
          <h2 className="text-sm font-semibold text-ink flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600" /> O que você enviou</h2>
          <ul className="mt-3 text-sm text-ink-soft space-y-1.5">
            <li>Especialidades: {v.application.business.specialties.map(specialtyLabel).join(', ')}</li>
            <li>Documento: {v.application.document.type.toUpperCase()} (frente e verso)</li>
            <li>Biometria: {v.application.biometrics.similarity ? `${v.application.biometrics.similarity}% de similaridade` : '—'}</li>
            <li>{v.application.experience.certificates.filter(c => c.file).length} certificado(s) · {v.application.experience.portfolio.length} foto(s) de trabalhos</li>
          </ul>
        </div>
        <div className="bg-surface rounded-2xl border border-line p-5">
          <h2 className="text-sm font-semibold text-ink flex items-center gap-2"><Clock className="w-4 h-4 text-muted" /> Histórico</h2>
          <ol className="mt-3 space-y-2">
            {[...v.audit].reverse().map((e, i) => (
              <li key={i} className="text-sm">
                <span className="text-ink">{ACTION_LABEL[e.action] ?? e.action}</span>
                <span className="text-xs text-muted"> · {when(e.at)}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {resubmitting && (
        <Portal>
          <div className="fixed inset-0 z-[70] overflow-y-auto bg-canvas" data-lenis-prevent>
            <ProviderOnboarding
              onExit={() => setResubmitting(false)}
              onSubmitted={() => setResubmitting(false)}
              resubmit={{ verificationId: v.id, application: v.application, startStep, items: v.decision?.items, message: v.decision?.message }}
            />
          </div>
        </Portal>
      )}
    </div>
  );
};

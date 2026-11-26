import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import {
  ArrowLeft, Search, ShieldCheck, ShieldX, FileWarning, CheckCircle2, XCircle, AlertTriangle, ScanFace, BadgeCheck,
  FileText, Phone, Clock, X, IdCard, Award, Images, Wallet, ListChecks,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ProviderVerification, VerificationFile, VerificationStatus } from '../../types';
import {
  STATUS_META, ADJUSTABLE_ITEMS, specialtyLabel, verificationFlags, isValidCPF, isValidCNPJ, ageFrom, isExpired, certificatesFor, crossCheck,
} from '../../lib/verification';
import { DOC_FACE_REGION } from '../../data/verificationSeed';
import { Lightbox } from '../onboarding/ui';
import { Portal } from '../common/Portal';

const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const brDate = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '—');

type Filter = 'todos' | VerificationStatus;
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'pendente', label: 'Pendente' },
  { id: 'em_analise', label: 'Em análise' },
  { id: 'ajuste', label: 'Pendência de documento' },
  { id: 'aprovado', label: 'Aprovado' },
  { id: 'reprovado', label: 'Reprovado' },
];

const ACTION_LABEL: Record<string, string> = {
  enviado: 'Cadastro enviado',
  analise_iniciada: 'Análise iniciada',
  aprovado: 'Aprovado',
  reprovado: 'Reprovado',
  ajuste_solicitado: 'Ajuste solicitado',
  reenviado: 'Documentos reenviados',
};

const StatusPill: React.FC<{ status: VerificationStatus }> = ({ status }) => (
  <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap ${STATUS_META[status].cls}`}>
    <span className={`w-1.5 h-1.5 rounded-full ${STATUS_META[status].dot}`} />
    {STATUS_META[status].label}
  </span>
);

/** contagem para o badge do menu */
export const pendingVerificationCount = (list: ProviderVerification[]) => list.filter(v => v.status === 'pendente' || v.status === 'em_analise').length;

// ================================== lista ==================================
export const VerificationQueue: React.FC = () => {
  const { verifications, startVerificationReview } = useApp();
  const [filter, setFilter] = useState<Filter>('todos');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { todos: verifications.length };
    verifications.forEach(v => { c[v.status] = (c[v.status] ?? 0) + 1; });
    return c;
  }, [verifications]);

  const list = verifications
    .filter(v => filter === 'todos' || v.status === filter)
    .filter(v => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      const p = v.application.personal;
      return [p.fullName, p.email, p.cpf, v.application.business.specialties.map(specialtyLabel).join(' ')].join(' ').toLowerCase().includes(q);
    })
    .sort((a, b) => {
      // pendentes primeiro, depois os mais recentes
      const rank = (s: VerificationStatus) => (s === 'pendente' ? 0 : s === 'em_analise' ? 1 : s === 'ajuste' ? 2 : 3);
      return rank(a.status) - rank(b.status) || b.submittedAt.localeCompare(a.submittedAt);
    });

  const open = verifications.find(v => v.id === openId);
  if (open) return <VerificationDetail v={open} onBack={() => setOpenId(null)} />;

  const card = 'bg-surface rounded-2xl border border-line shadow-xs';
  return (
    <div className={`${card} p-5 sm:p-6 space-y-4`}>
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pb-3 border-b border-line">
        <div>
          <h3 className="text-base font-semibold text-ink">Verificação de prestadores</h3>
          <p className="text-sm text-muted">Analise documentos, biometria e certificados antes de liberar chamados.</p>
        </div>
        <label className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar nome, CPF, e-mail…" aria-label="Buscar cadastros"
            className="w-full pl-9 pr-3 py-2 text-sm bg-surface border border-line rounded-lg focus:outline-none focus:border-brand" />
        </label>
      </div>

      <div className="flex gap-1.5 overflow-x-auto scrollbar-none -mx-1 px-1" role="tablist" aria-label="Filtrar por situação">
        {FILTERS.map(f => (
          <button key={f.id} role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 rounded-full text-sm whitespace-nowrap border transition-colors cursor-pointer ${filter === f.id ? 'bg-ink text-white border-ink' : 'bg-surface text-ink-soft border-line hover:border-line-strong'}`}>
            {f.label} <span className={filter === f.id ? 'text-white/70' : 'text-faint'}>{counts[f.id] ?? 0}</span>
          </button>
        ))}
      </div>

      <ul className="divide-y divide-line">
        <AnimatePresence initial={false}>
          {list.map(v => {
            const p = v.application.personal;
            const flags = verificationFlags(v);
            return (
              <motion.li key={v.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <button
                  type="button"
                  onClick={() => { startVerificationReview(v.id); setOpenId(v.id); }}
                  className="w-full py-3.5 flex items-center gap-3 text-left hover:bg-subtle/70 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  {v.application.biometrics.selfie?.dataUrl
                    ? <img src={v.application.biometrics.selfie.dataUrl} alt="" className="w-11 h-11 rounded-full object-cover border border-line shrink-0" />
                    : <span className="w-11 h-11 rounded-full bg-subtle shrink-0" />}
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-ink truncate">{p.fullName}</span>
                      <StatusPill status={v.status} />
                    </span>
                    <span className="block text-xs text-muted truncate mt-0.5">
                      {v.application.business.specialties.map(specialtyLabel).join(', ')} · enviado {when(v.submittedAt)}
                    </span>
                    {flags.length > 0 && (
                      <span className="flex flex-wrap gap-1 mt-1.5">
                        {flags.map(f => (
                          <span key={f} className="text-[11px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />{f}</span>
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="hidden sm:block text-xs font-semibold text-brand-ink whitespace-nowrap">Analisar →</span>
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
        {list.length === 0 && <li className="py-10 text-center text-sm text-muted">Nenhum cadastro com esse filtro.</li>}
      </ul>
    </div>
  );
};

// ================================ detalhe ================================
const Section: React.FC<{ icon: React.ElementType; title: string; children: React.ReactNode; className?: string }> = ({ icon: Icon, title, children, className = '' }) => (
  <section className={`bg-surface rounded-2xl border border-line p-5 ${className}`}>
    <h4 className="text-sm font-semibold text-ink flex items-center gap-2 mb-3"><Icon className="w-4 h-4 text-muted" /> {title}</h4>
    {children}
  </section>
);

const Check: React.FC<{ ok: boolean; children: React.ReactNode }> = ({ ok, children }) => (
  <span className={`inline-flex items-center gap-1 text-xs font-medium ${ok ? 'text-emerald-700' : 'text-rose-600'}`}>
    {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />} {children}
  </span>
);

/** Recorte do ROSTO na foto do documento (mesmo enquadramento da selfie, 4:5) */
const DocFaceCrop: React.FC<{ f?: VerificationFile; onOpen: () => void; className?: string }> = ({ f, onOpen, className = '' }) => {
  const R = DOC_FACE_REGION;
  if (!f?.dataUrl) return <span className={`rounded-lg border border-dashed border-rose-300 bg-rose-50/50 flex items-center justify-center text-xs text-rose-600 ${className}`}>Sem foto do documento</span>;
  return (
    <button type="button" onClick={onOpen} className={`relative overflow-hidden rounded-lg border border-line bg-white cursor-zoom-in ${className}`} aria-label="Ampliar documento">
      <img
        src={f.dataUrl}
        alt="Rosto na foto do documento"
        className="absolute max-w-none"
        style={{ width: `${100 / R.w}%`, height: `${100 / R.h}%`, left: `${(-R.x / R.w) * 100}%`, top: `${(-R.y / R.h) * 100}%` }}
      />
      <span className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[11px] px-2 py-1 text-left">Rosto no documento</span>
    </button>
  );
};

const VerificationDetail: React.FC<{ v: ProviderVerification; onBack: () => void }> = ({ v, onBack }) => {
  const { decideVerification, updateVerificationChecklist } = useApp();
  const [lightbox, setLightbox] = useState<VerificationFile | null>(null);
  const [modal, setModal] = useState<null | 'reprovar' | 'ajuste' | 'justificar'>(null);
  const a = v.application;
  const flags = verificationFlags(v);
  const closed = v.status === 'aprovado' || v.status === 'reprovado';
  const cross = crossCheck(a);
  const divergences = (cross ?? []).filter(c => !c.ok);
  // com divergência, "dados batem" não pode ser marcado
  const checklist = divergences.length ? { ...v.checklist, documents: false } : v.checklist;
  const allChecked = Object.values(checklist).every(Boolean);
  const age = ageFrom(a.personal.birthDate);

  const Thumb: React.FC<{ f?: VerificationFile; label: string; className?: string }> = ({ f, label, className = '' }) =>
    f?.dataUrl ? (
      <button type="button" onClick={() => setLightbox(f)} className={`group relative rounded-lg overflow-hidden border border-line bg-white cursor-zoom-in ${className}`} aria-label={`Ampliar ${label}`}>
        <img src={f.dataUrl} alt={label} className="w-full h-full object-cover" />
        <span className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[11px] px-2 py-1 text-left">{label}</span>
      </button>
    ) : f ? (
      <button type="button" onClick={() => setLightbox(f)} className={`rounded-lg border border-line bg-subtle flex flex-col items-center justify-center gap-1 text-xs text-muted p-2 cursor-pointer ${className}`}>
        <FileText className="w-5 h-5" /> {f.name}
      </button>
    ) : (
      <span className={`rounded-lg border border-dashed border-rose-300 bg-rose-50/50 flex items-center justify-center text-xs text-rose-600 ${className}`}>{label}: não enviado</span>
    );

  // aprovar só com checklist completo; senão, justificativa escrita (vai para a auditoria)
  const approve = () => {
    if (!allChecked) { setModal('justificar'); return; }
    decideVerification(v.id, 'aprovado');
    toast.success(`${a.personal.fullName} aprovado(a)`, { description: 'Selo "Cadastro verificado" liberado e primeiro chamado enviado.' });
  };

  const checklistItems: Array<[keyof ProviderVerification['checklist'], string]> = [
    ['identity', 'Identidade confere (documento × selfie)'],
    ['documents', `CPF${a.business.kind === 'empresa' || a.business.cnpj ? '/CNPJ' : ''} válidos e dados batem`],
    ['certificates', 'Certificados compatíveis com as especialidades'],
    ['background', 'Antecedentes e comprovante de endereço ok'],
  ];

  return (
    <div className="space-y-5">
      {/* cabeçalho */}
      <div className="bg-surface rounded-2xl border border-line p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center gap-4">
        <button type="button" onClick={onBack} className="self-start p-2 rounded-lg border border-line hover:bg-subtle cursor-pointer" aria-label="Voltar para a fila"><ArrowLeft className="w-4 h-4" /></button>
        <div className="flex items-center gap-4 flex-1 min-w-0">
          {a.biometrics.selfie?.dataUrl && <img src={a.biometrics.selfie.dataUrl} alt="" className="w-14 h-14 rounded-full object-cover border border-line" />}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-semibold text-ink">{a.personal.fullName}</h3>
              <StatusPill status={v.status} />
            </div>
            <p className="text-sm text-muted">{a.business.specialties.map(specialtyLabel).join(', ')} · {a.business.yearsExperience} anos · enviado {when(v.submittedAt)}</p>
            {flags.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {flags.map(f => <span key={f} className="text-[11px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />{f}</span>)}
              </div>
            )}
          </div>
        </div>
        {!closed && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setModal('ajuste')} className="px-3.5 py-2 rounded-lg border border-purple-200 bg-surface hover:bg-purple-50 text-purple-800 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"><FileWarning className="w-4 h-4" /> Solicitar ajuste</button>
            <button type="button" onClick={() => setModal('reprovar')} className="px-3.5 py-2 rounded-lg border border-rose-200 bg-surface hover:bg-rose-50 text-rose-700 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"><ShieldX className="w-4 h-4" /> Reprovar</button>
            <button type="button" onClick={approve} className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"><ShieldCheck className="w-4 h-4" /> Aprovar</button>
          </div>
        )}
      </div>


      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <Section icon={IdCard} title="Dados pessoais e atuação">
            <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <div><dt className="text-muted text-xs">CPF</dt><dd className="font-mono text-ink flex items-center gap-2">{a.personal.cpf} <Check ok={isValidCPF(a.personal.cpf)}>{isValidCPF(a.personal.cpf) ? 'válido' : 'inválido'}</Check></dd></div>
              <div><dt className="text-muted text-xs">Nascimento</dt><dd className="text-ink">{brDate(a.personal.birthDate)} · {age} anos</dd></div>
              <div><dt className="text-muted text-xs">Celular</dt><dd className="text-ink flex items-center gap-2">{a.personal.phone} {a.personal.phoneVerified && <Check ok>SMS confirmado</Check>}</dd></div>
              <div><dt className="text-muted text-xs">E-mail</dt><dd className="text-ink truncate">{a.personal.email}</dd></div>
              <div><dt className="text-muted text-xs">Tipo</dt><dd className="text-ink">{a.business.kind === 'empresa' ? `Empresa · ${a.business.companyName}` : 'Pessoa física / MEI'}</dd></div>
              {a.business.cnpj && <div><dt className="text-muted text-xs">CNPJ</dt><dd className="font-mono text-ink flex items-center gap-2">{a.business.cnpj} <Check ok={isValidCNPJ(a.business.cnpj)}>{isValidCNPJ(a.business.cnpj) ? 'válido' : 'inválido'}</Check></dd></div>}
              <div className="sm:col-span-2"><dt className="text-muted text-xs">Atende</dt><dd className="text-ink">{a.business.cities} · raio de {a.business.radiusKm} km</dd></div>
            </dl>
            {/* validação cruzada: informado × documento */}
            <div className={`mt-4 rounded-xl border p-3 ${divergences.length ? 'border-rose-200 bg-rose-50/60' : 'border-line bg-subtle'}`}>
              <p className="text-xs font-semibold text-ink-soft mb-1.5">Conferência com o documento</p>
              {cross ? (
                <ul className="space-y-1 text-sm">
                  {cross.map(c => (
                    <li key={c.key} className={`flex flex-wrap items-center gap-x-2 ${c.ok ? 'text-emerald-700' : 'text-rose-700 font-medium'}`}>
                      {c.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                      {c.label}: {c.ok ? 'confere' : <>diverge — informado <strong>{c.informed}</strong>, no documento <strong>{c.document}</strong></>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Leitura automática indisponível (foto ilegível ou enviada sem leitura). Confira nome, CPF e nascimento na imagem.</p>
              )}
            </div>
          </Section>

          <Section icon={IdCard} title={`Documento com foto (${a.document.type.toUpperCase()})`}>
            <div className="grid grid-cols-2 gap-3">
              <Thumb f={a.document.front} label="Frente" className="aspect-[856/540]" />
              <Thumb f={a.document.back} label="Verso" className="aspect-[856/540]" />
            </div>
            <div className="mt-3"><Check ok={a.document.legibility === 'ok'}>{a.document.legibility === 'ok' ? 'Legível na checagem automática' : 'Foto ilegível / borrada'}</Check></div>
          </Section>

          <Section icon={ScanFace} title="Biometria facial">
            {/* lado a lado, mesmo tamanho: selfie × rosto recortado do documento */}
            <div className="grid grid-cols-2 gap-3 max-w-sm">
              <Thumb f={a.biometrics.selfie} label="Selfie (prova de vida)" className="aspect-[4/5]" />
              <DocFaceCrop f={a.document.front} onOpen={() => a.document.front && setLightbox(a.document.front)} className="aspect-[4/5]" />
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
              <span className={`text-sm font-semibold ${(a.biometrics.similarity ?? 0) >= 90 ? 'text-emerald-700' : 'text-rose-600'}`}>Similaridade {a.biometrics.similarity ?? '—'}%</span>
              <Check ok={a.biometrics.liveness === 'aprovada'}>Prova de vida: {a.biometrics.liveness === 'aprovada' ? 'aprovada' : 'não realizada (selfie enviada)'}</Check>
              <span className="text-xs text-muted">Consentimento LGPD: {a.biometrics.consent ? 'sim' : 'não'}</span>
            </div>
          </Section>

          <Section icon={Award} title="Certificados">
            <ul className="space-y-2">
              {a.experience.certificates.map(c => {
                const expired = isExpired(c.expiresAt);
                const req = certificatesFor(a.business.specialties).find(r => r.type === c.type);
                return (
                  <li key={c.id} className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 ${expired ? 'border-rose-200 bg-rose-50/60' : 'border-line'}`}>
                    <span className="min-w-0">
                      <span className="block text-sm text-ink truncate">{c.type} {req?.required && <span className="text-[11px] text-muted">(obrigatório)</span>}</span>
                      <span className={`text-xs ${expired ? 'text-rose-600 font-semibold' : 'text-muted'}`}>{c.expiresAt ? `${expired ? 'Vencido em' : 'Válido até'} ${brDate(c.expiresAt)}` : 'Sem validade'}</span>
                    </span>
                    {c.file && <button type="button" onClick={() => setLightbox(c.file!)} className="text-xs font-semibold text-brand-ink hover:underline cursor-pointer shrink-0">Abrir</button>}
                  </li>
                );
              })}
              {a.experience.certificates.length === 0 && <li className="text-sm text-muted">Nenhum certificado enviado.</li>}
            </ul>
          </Section>

          <Section icon={Images} title={`Portfólio (${a.experience.portfolio.length})`}>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {a.experience.portfolio.map((p, i) => <Thumb key={i} f={p} label={p.name.replace(/\.\w+$/, '')} className="aspect-square" />)}
            </div>
          </Section>
        </div>

        <div className="space-y-5">
          <Section icon={ListChecks} title="Checklist do analista">
            <ul className="space-y-2">
              {checklistItems.map(([k, label]) => {
                const blocked = k === 'documents' && divergences.length > 0;
                return (
                  <li key={k}>
                    <label className={`flex items-start gap-2.5 text-sm ${blocked ? 'text-rose-700 cursor-not-allowed' : 'text-ink-soft cursor-pointer'}`}>
                      <input type="checkbox" disabled={closed || blocked} checked={checklist[k]} onChange={e => updateVerificationChecklist(v.id, { ...v.checklist, [k]: e.target.checked })} className="mt-0.5 w-4 h-4 accent-[var(--color-brand)]" />
                      <span>
                        {label}
                        {blocked && <span className="block text-xs mt-0.5">{divergences.map(d => `${d.label} diverge do documento`).join(' · ')}</span>}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section icon={Phone} title="Referências">
            <ul className="space-y-2 text-sm">
              {a.experience.references.filter(r => r.name).map((r, i) => (
                <li key={i}><span className="text-ink">{r.name}</span><span className="block text-xs text-muted font-mono">{r.phone}</span></li>
              ))}
            </ul>
          </Section>

          <Section icon={Wallet} title="Comprovantes e recebimento">
            <div className="grid grid-cols-2 gap-2">
              <Thumb f={a.compliance.addressProof} label="Endereço" className="aspect-[3/4]" />
              <Thumb f={a.compliance.criminalRecord} label="Antecedentes" className="aspect-[3/4]" />
            </div>
            <p className="mt-3 text-xs text-muted">
              Recebimento: {a.compliance.payout.kind === 'pix' ? `Pix ${a.compliance.payout.pixKey.replace(/^(.{3})[^@]*(@.*)?$/, '$1•••$2')}` : `${a.compliance.payout.bank} · ag. ${a.compliance.payout.agency}`}
            </p>
          </Section>

          <Section icon={Clock} title="Histórico (auditoria)">
            <ol className="space-y-3">
              {[...v.audit].reverse().map((e, i) => (
                <li key={i} className="text-sm">
                  <span className="font-medium text-ink">{ACTION_LABEL[e.action] ?? e.action}</span>
                  <span className="block text-xs text-muted">{e.by} · {when(e.at)}</span>
                  {e.note && <span className="block text-xs text-ink-soft mt-0.5">“{e.note}”</span>}
                </li>
              ))}
            </ol>
          </Section>
        </div>
      </div>

      <Lightbox file={lightbox} onClose={() => setLightbox(null)} />
      {modal && (
        <DecisionModal
          kind={modal}
          v={v}
          missing={checklistItems.filter(([k]) => !checklist[k]).map(([, l]) => l)}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
};

// ======================= reprovar / solicitar ajuste =======================
const REJECT_REASONS = [
  'Documento ilegível ou adulterado',
  'Rosto não confere com o documento',
  'Antecedentes incompatíveis com a atividade',
  'Dados divergentes (CPF/CNPJ)',
  'Outro motivo',
];

const DecisionModal: React.FC<{ kind: 'reprovar' | 'ajuste' | 'justificar'; v: ProviderVerification; missing?: string[]; onClose: () => void }> = ({ kind, v, missing = [], onClose }) => {
  const { decideVerification } = useApp();
  const flags = verificationFlags(v);
  const divergent = flags.some(f => f.includes('diverge do documento'));
  const [reason, setReason] = useState(flags.includes('Documento ilegível') ? REJECT_REASONS[0] : '');
  const [details, setDetails] = useState('');
  const [items, setItems] = useState<string[]>([
    ...(flags.includes('Certificado vencido') ? ['Certificados'] : []),
    ...(flags.includes('Documento ilegível') || divergent ? ['Documento (frente e verso)'] : []),
  ]);
  const [message, setMessage] = useState(
    [
      flags.includes('Certificado vencido') ? 'Seu certificado NR-35 está vencido: envie o certificado de reciclagem atualizado.' : '',
      divergent ? `Os dados informados não batem com o documento (${flags.filter(f => f.includes('diverge')).map(f => f.replace(' diverge do documento', '').toLowerCase()).join(', ')}). Confira e reenvie o documento.` : '',
    ].filter(Boolean).join(' '),
  );
  const [justification, setJustification] = useState('');
  const [error, setError] = useState('');
  const name = v.application.personal.fullName;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === 'justificar') {
      if (justification.trim().length < 20) return setError('Escreva a justificativa (mínimo 20 caracteres). Ela fica registrada na auditoria.');
      decideVerification(v.id, 'aprovado', { message: justification.trim() });
      toast.success(`${name} aprovado(a) com justificativa`, { description: 'Registrado na trilha de auditoria.' });
      onClose();
      return;
    }
    if (kind === 'reprovar') {
      if (!reason) return setError('Escolha o motivo da reprovação.');
      if (reason === 'Outro motivo' && details.trim().length < 10) return setError('Descreva o motivo (mínimo 10 caracteres).');
      decideVerification(v.id, 'reprovado', { reason: details.trim() ? `${reason}: ${details.trim()}` : reason });
      toast.error(`Cadastro de ${name} reprovado`, { description: 'O prestador foi avisado com o motivo.' });
    } else {
      if (items.length === 0) return setError('Escolha pelo menos um documento para reenviar.');
      if (message.trim().length < 10) return setError('Escreva uma mensagem para o prestador (mínimo 10 caracteres).');
      decideVerification(v.id, 'ajuste', { items, message: message.trim() });
      toast.info(`Ajuste solicitado a ${name}`, { description: items.join(', ') });
    }
    onClose();
  };

  return (
    <Portal>
      <div className="fixed inset-0 z-[70] bg-gray-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 anim-fade" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
        <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="decision-title" className="bg-surface w-full sm:max-w-lg max-h-[90vh] rounded-t-2xl sm:rounded-2xl border border-line shadow-xl overflow-hidden flex flex-col anim-pop">
          <div className="px-6 pt-5 pb-4 border-b border-line flex items-start justify-between gap-4 shrink-0">
            <div className="min-w-0">
              <h2 id="decision-title" className="text-lg font-semibold text-ink">{kind === 'reprovar' ? 'Reprovar cadastro' : kind === 'ajuste' ? 'Solicitar ajuste' : 'Aprovar com justificativa'}</h2>
              <p className="text-sm text-muted truncate">{name}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Fechar" className="p-2 -m-1 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"><X className="w-5 h-5" /></button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
            {kind === 'justificar' ? (
              <>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  <p className="font-semibold">O checklist não está completo:</p>
                  <ul className="mt-1 list-disc pl-5">{missing.map(m => <li key={m}>{m}</li>)}</ul>
                </div>
                <label className="block">
                  <span className="text-sm font-semibold text-ink-soft">Justificativa para aprovar <span className="text-rose-600">*</span></span>
                  <textarea rows={4} value={justification} aria-invalid={!!error} onChange={e => { setJustification(e.target.value); setError(''); }}
                    className="mt-1.5 w-full px-3 py-2.5 text-sm bg-surface border border-line rounded-lg focus:outline-none focus:border-brand"
                    placeholder="Ex.: data de nascimento conferida por videochamada com o documento original." />
                </label>
              </>
            ) : kind === 'reprovar' ? (
              <>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-ink-soft mb-1">Motivo <span className="text-rose-600">*</span></legend>
                  {REJECT_REASONS.map(r => (
                    <label key={r} className="flex items-center gap-2.5 text-sm text-ink-soft cursor-pointer">
                      <input type="radio" name="reason" checked={reason === r} onChange={() => { setReason(r); setError(''); }} className="accent-[var(--color-brand)]" /> {r}
                    </label>
                  ))}
                </fieldset>
                <label className="block">
                  <span className="text-sm font-semibold text-ink-soft">Detalhes {reason === 'Outro motivo' && <span className="text-rose-600">*</span>}</span>
                  <textarea rows={3} value={details} onChange={e => { setDetails(e.target.value); setError(''); }} className="mt-1.5 w-full px-3 py-2.5 text-sm bg-surface border border-line rounded-lg focus:outline-none focus:border-brand" placeholder="O que o prestador precisa saber" />
                </label>
              </>
            ) : (
              <>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-ink-soft mb-1">O que precisa ser reenviado <span className="text-rose-600">*</span></legend>
                  {ADJUSTABLE_ITEMS.map(it => (
                    <label key={it} className="flex items-center gap-2.5 text-sm text-ink-soft cursor-pointer">
                      <input type="checkbox" checked={items.includes(it)} onChange={e => { setItems(e.target.checked ? [...items, it] : items.filter(x => x !== it)); setError(''); }} className="w-4 h-4 accent-[var(--color-brand)]" /> {it}
                    </label>
                  ))}
                </fieldset>
                <label className="block">
                  <span className="text-sm font-semibold text-ink-soft">Mensagem ao prestador <span className="text-rose-600">*</span></span>
                  <textarea rows={3} value={message} onChange={e => { setMessage(e.target.value); setError(''); }} className="mt-1.5 w-full px-3 py-2.5 text-sm bg-surface border border-line rounded-lg focus:outline-none focus:border-brand" />
                </label>
              </>
            )}
            {error && <p className="text-sm text-rose-600 flex items-center gap-1.5" role="alert"><AlertTriangle className="w-4 h-4" /> {error}</p>}
            <p className="text-xs text-muted flex items-center gap-1.5"><BadgeCheck className="w-3.5 h-3.5" /> A decisão fica registrada no histórico com seu nome e horário.</p>
          </div>
          <div className="shrink-0 px-6 py-4 border-t border-line bg-surface flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2.5 text-sm font-medium text-muted hover:text-ink rounded-lg cursor-pointer">Cancelar</button>
            <button type="submit" className={`px-5 py-2.5 text-sm font-semibold text-white rounded-lg cursor-pointer ${kind === 'reprovar' ? 'bg-rose-600 hover:bg-rose-700' : kind === 'ajuste' ? 'bg-purple-700 hover:bg-purple-800' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
              {kind === 'reprovar' ? 'Reprovar cadastro' : kind === 'ajuste' ? 'Enviar pedido de ajuste' : 'Aprovar e registrar justificativa'}
            </button>
          </div>
        </form>
      </div>
    </Portal>
  );
};

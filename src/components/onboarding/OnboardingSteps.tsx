import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { CheckCircle2, Eye, EyeOff, MessageSquareText, ShieldCheck, ScanFace, Plus, Trash2, Pencil, Sparkles, AlertTriangle, BadgeCheck, Upload } from 'lucide-react';
import type { ProviderApplication, ProviderCertificate, VerificationFile } from '../../types';
import {
  SPECIALTIES, certificatesFor, specialtyLabel, maskCPF, maskCNPJ, maskPhone, isValidPhone, DEMO_SMS_CODE,
  sharpnessScore, SHARPNESS_MIN, fileToVerificationFile, isExpired, STEPS, StepErrors, ageFrom, crossCheck,
} from '../../lib/verification';
import { DEMO_SELFIE, demoDocument, demoCertificate, demoWork, demoPaper } from '../../data/verificationSeed';
import { Field, inputCls, SectionTitle, Chip, FileSlot, ErrorText, Lightbox } from './ui';
import { FaceCapture } from './FaceCapture';

export type SetApp = (fn: (a: ProviderApplication) => ProviderApplication) => void;
type StepProps = { a: ProviderApplication; set: SetApp; errors: StepErrors };

const brDate = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '—');

// ============================== 1. Dados pessoais ==============================
export const StepPersonal: React.FC<StepProps & {
  password: string; confirm: string; setPassword: (v: string) => void; setConfirm: (v: string) => void; askPassword: boolean;
}> = ({ a, set, errors, password, confirm, setPassword, setConfirm, askPassword }) => {
  const p = a.personal;
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [codeError, setCodeError] = useState('');
  const [showPw, setShowPw] = useState(false);
  const up = (patch: Partial<ProviderApplication['personal']>) => set(x => ({ ...x, personal: { ...x.personal, ...patch } }));

  const sendCode = () => {
    if (!isValidPhone(p.phone)) { setCodeError('Digite um celular válido antes de pedir o código.'); return; }
    setSending(true);
    setCodeError('');
    window.setTimeout(() => {
      setSending(false);
      setCodeSent(true);
      toast.info('Código enviado por SMS', { description: `Modo demo: use ${DEMO_SMS_CODE}` });
    }, 800);
  };
  const verify = () => {
    if (code === DEMO_SMS_CODE) { up({ phoneVerified: true }); setCodeError(''); toast.success('Celular confirmado'); }
    else setCodeError('Código incorreto. Confira o SMS e tente de novo.');
  };
  const age = ageFrom(p.birthDate);

  return (
    <div className="space-y-5">
      <SectionTitle title="Seus dados pessoais" text="Usamos estes dados para confirmar sua identidade. Eles não aparecem para os condomínios." />
      <Field label="Nome completo" required error={errors.fullName}>
        {f => <input {...f} className={inputCls(!!errors.fullName)} value={p.fullName} autoComplete="name" onChange={e => up({ fullName: e.target.value })} placeholder="Como está no documento" />}
      </Field>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="CPF" required error={errors.cpf}>
          {f => <input {...f} className={`${inputCls(!!errors.cpf)} font-mono`} inputMode="numeric" value={p.cpf} onChange={e => up({ cpf: maskCPF(e.target.value) })} placeholder="000.000.000-00" />}
        </Field>
        <Field label="Data de nascimento" required error={errors.birthDate} hint={age >= 18 ? `${age} anos` : 'É preciso ter 18 anos ou mais'}>
          {f => <input {...f} type="date" className={inputCls(!!errors.birthDate)} value={p.birthDate} max={new Date().toISOString().slice(0, 10)} onChange={e => up({ birthDate: e.target.value })} />}
        </Field>
      </div>

      <Field label="Celular" required error={codeError || (p.phoneVerified ? undefined : errors.phone)}>
        {f => (
          <div className="flex gap-2">
            <input
              {...f}
              className={`${inputCls(!!(errors.phone || codeError))} font-mono`}
              inputMode="tel"
              autoComplete="tel"
              value={p.phone}
              disabled={p.phoneVerified}
              onChange={e => { up({ phone: maskPhone(e.target.value), phoneVerified: false }); setCodeSent(false); setCode(''); }}
              placeholder="(14) 99999-9999"
            />
            {p.phoneVerified ? (
              <span className="shrink-0 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Confirmado
              </span>
            ) : (
              <button type="button" onClick={sendCode} disabled={sending} className="shrink-0 px-3.5 rounded-xl border border-line bg-surface hover:bg-subtle text-sm font-semibold text-ink-soft flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
                {sending ? <span className="w-4 h-4 border-2 border-brand/30 border-t-brand rounded-full animate-spin" /> : <MessageSquareText className="w-4 h-4" />}
                {codeSent ? 'Reenviar' : 'Enviar código'}
              </button>
            )}
          </div>
        )}
      </Field>
      {codeSent && !p.phoneVerified && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="rounded-xl border border-line bg-subtle p-4 space-y-3">
          <p className="text-sm text-ink-soft">Digite o código de 6 números enviado para <strong className="text-ink">{p.phone}</strong>.</p>
          <div className="flex gap-2">
            <input
              aria-label="Código do SMS"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setCodeError(''); }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); verify(); } }}
              className={`${inputCls(!!codeError)} font-mono tracking-[0.4em] text-center max-w-[200px]`}
              placeholder="000000"
            />
            <button type="button" onClick={verify} className="px-4 rounded-xl bg-ink text-white text-sm font-semibold cursor-pointer">Confirmar</button>
          </div>
          <p className="text-xs text-faint">Modo demo: o código é <span className="font-mono font-semibold text-ink-soft">{DEMO_SMS_CODE}</span>.</p>
        </motion.div>
      )}

      <Field label="E-mail" required error={errors.email} hint="Será seu login na plataforma.">
        {f => <input {...f} type="email" autoComplete="email" className={inputCls(!!errors.email)} value={p.email} onChange={e => up({ email: e.target.value })} placeholder="voce@email.com" />}
      </Field>
      {askPassword && (
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Senha" required error={errors.password} hint="8+ caracteres, com letras e números">
            {f => (
              <div className="relative">
                <input {...f} type={showPw ? 'text' : 'password'} autoComplete="new-password" className={`auth-input ${inputCls(!!errors.password)} pr-11`} value={password} onChange={e => setPassword(e.target.value)} />
                <button type="button" onClick={() => setShowPw(s => !s)} aria-label={showPw ? 'Ocultar senha' : 'Mostrar senha'} className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg text-faint hover:text-ink-soft cursor-pointer">
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            )}
          </Field>
          <Field label="Confirme a senha" required error={errors.confirm}>
            {f => <input {...f} type={showPw ? 'text' : 'password'} autoComplete="new-password" className={`auth-input ${inputCls(!!errors.confirm)}`} value={confirm} onChange={e => setConfirm(e.target.value)} />}
          </Field>
        </div>
      )}
    </div>
  );
};

// ================================== 2. Atuação ==================================
export const StepBusiness: React.FC<StepProps> = ({ a, set, errors }) => {
  const b = a.business;
  const up = (patch: Partial<ProviderApplication['business']>) => set(x => ({ ...x, business: { ...x.business, ...patch } }));
  return (
    <div className="space-y-5">
      <SectionTitle title="Como você atua" text="Isso define quais chamados você vai receber." />
      <div>
        <p className="text-sm font-semibold text-ink-soft mb-1.5">Você trabalha como</p>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de cadastro">
          {([['mei', 'Pessoa física / MEI', 'Autônomo, com ou sem MEI'], ['empresa', 'Empresa', 'Com CNPJ e razão social']] as const).map(([id, label, hint]) => (
            <button key={id} type="button" role="radio" aria-checked={b.kind === id} onClick={() => up({ kind: id })}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${b.kind === id ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-surface hover:border-line-strong'}`}>
              <span className="block text-sm font-semibold text-ink">{label}</span>
              <span className="block text-xs text-muted">{hint}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label={b.kind === 'empresa' ? 'CNPJ' : 'CNPJ do MEI (opcional)'} required={b.kind === 'empresa'} error={errors.cnpj}>
          {f => <input {...f} className={`${inputCls(!!errors.cnpj)} font-mono`} inputMode="numeric" value={b.cnpj} onChange={e => up({ cnpj: maskCNPJ(e.target.value) })} placeholder="00.000.000/0000-00" />}
        </Field>
        {b.kind === 'empresa' && (
          <Field label="Razão social" required error={errors.companyName}>
            {f => <input {...f} className={inputCls(!!errors.companyName)} value={b.companyName} onChange={e => up({ companyName: e.target.value })} />}
          </Field>
        )}
      </div>
      <div>
        <p className="text-sm font-semibold text-ink-soft mb-1.5">Especialidades <span className="text-rose-600">*</span></p>
        <div className="flex flex-wrap gap-2">
          {SPECIALTIES.map(s => (
            <Chip key={s.id} active={b.specialties.includes(s.id)} onClick={() => up({ specialties: b.specialties.includes(s.id) ? b.specialties.filter(x => x !== s.id) : [...b.specialties, s.id] })}>
              {s.label}
            </Chip>
          ))}
        </div>
        <ErrorText>{errors.specialties}</ErrorText>
      </div>
      <Field label="Cidades onde atende" required error={errors.cities} hint="Separe por vírgula. Ex.: Marília, Garça, Pompeia">
        {f => <input {...f} className={inputCls(!!errors.cities)} value={b.cities} onChange={e => up({ cities: e.target.value })} />}
      </Field>
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="radius" className="block text-sm font-semibold text-ink-soft mb-1.5">Raio de atendimento: <span className="text-ink">{b.radiusKm} km</span></label>
          <input id="radius" type="range" min={5} max={100} step={5} value={b.radiusKm} onChange={e => up({ radiusKm: Number(e.target.value) })} className="w-full accent-[var(--color-brand)]" />
        </div>
        <Field label="Anos de experiência" required error={errors.yearsExperience}>
          {f => <input {...f} type="number" min={0} max={60} className={inputCls(!!errors.yearsExperience)} value={b.yearsExperience} onChange={e => up({ yearsExperience: Number(e.target.value) })} />}
        </Field>
      </div>
    </div>
  );
};

// ============================ 3. Documento com foto ============================
type SideCheck = 'idle' | 'checking' | 'ok' | 'borrado';

export const StepDocument: React.FC<StepProps> = ({ a, set, errors }) => {
  const d = a.document;
  const [check, setCheck] = useState<Record<'front' | 'back', SideCheck>>({
    front: d.front ? (d.legibility === 'borrado' ? 'borrado' : 'ok') : 'idle',
    back: d.back ? (d.legibility === 'borrado' ? 'borrado' : 'ok') : 'idle',
  });

  const upDoc = (patch: Partial<ProviderApplication['document']>) => set(x => ({ ...x, document: { ...x.document, ...patch } }));
  const checkRef = useRef(check);
  const applyCheck = (next: Record<'front' | 'back', SideCheck>) => {
    checkRef.current = next;
    setCheck(next);
    upDoc({ legibility: next.front === 'borrado' || next.back === 'borrado' ? 'borrado' : next.front === 'ok' && next.back === 'ok' ? 'ok' : 'pendente' });
  };

  const onFile = async (side: 'front' | 'back', f?: VerificationFile) => {
    // foto real: sem leitura automática (o analista confere os dados manualmente)
    upDoc({ [side]: f, ocr: undefined } as Partial<ProviderApplication['document']>);
    if (!f) { applyCheck({ ...checkRef.current, [side]: 'idle' }); return; }
    applyCheck({ ...checkRef.current, [side]: 'checking' });
    let ok = true;
    // checagem real de nitidez (fotos); imagens de exemplo (SVG) são sempre legíveis
    if (f.kind === 'image' && f.dataUrl && !f.dataUrl.startsWith('data:image/svg')) {
      const score = await sharpnessScore(f.dataUrl).catch(() => 999);
      ok = score >= SHARPNESS_MIN;
    }
    await new Promise(r => setTimeout(r, 900)); // tempo da "análise"
    applyCheck({ ...checkRef.current, [side]: ok ? 'ok' : 'borrado' });
  };

  const status = (s: SideCheck) =>
    s === 'checking' ? <span className="text-xs text-muted flex items-center gap-1.5"><span className="w-3.5 h-3.5 border-2 border-brand/30 border-t-brand rounded-full animate-spin" /> Verificando legibilidade…</span>
      : s === 'ok' ? <motion.span initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-xs font-semibold text-emerald-700 flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> Documento legível</motion.span>
        : s === 'borrado' ? <motion.span initial={{ x: -4 }} animate={{ x: [0, 4, -4, 0] }} className="text-xs font-semibold text-rose-600 flex items-center gap-1"><AlertTriangle className="w-4 h-4" /> Foto borrada, tente de novo</motion.span>
          : null;

  const useExample = () => {
    const ex = demoDocument(a.personal.fullName, a.personal.cpf, d.type, a.personal.birthDate || undefined);
    upDoc({ front: ex.front, back: ex.back, ocr: ex.ocr });
    applyCheck({ front: 'ok', back: 'ok' });
  };

  return (
    <div className="space-y-5">
      <SectionTitle title="Documento com foto" text="Envie frente e verso. Use um lugar bem iluminado, sem flash e sem cortar as bordas." />
      <div className="grid grid-cols-2 gap-2 max-w-sm" role="radiogroup" aria-label="Tipo de documento">
        {([['cnh', 'CNH'], ['rg', 'RG']] as const).map(([id, label]) => (
          <Chip key={id} active={d.type === id} onClick={() => upDoc({ type: id })}>{label}</Chip>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-5">
        <FileSlot label="Frente" guide="documento" capture value={d.front} onChange={f => onFile('front', f)} error={errors.front} status={status(check.front)} />
        <FileSlot label="Verso" guide="documento" capture value={d.back} onChange={f => onFile('back', f)} error={errors.back} status={status(check.back)} />
      </div>
      <ErrorText>{errors.legibility}</ErrorText>
      {d.front && d.back && (() => {
        const cc = crossCheck(a);
        return cc ? (
          <div className="rounded-xl border border-line p-4 text-sm">
            <p className="font-semibold text-ink mb-2">Conferência com o documento</p>
            <ul className="space-y-1">
              {cc.map(c => (
                <li key={c.key} className={`flex items-center gap-2 ${c.ok ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {c.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  {c.label}: {c.ok ? 'confere' : `informado ${c.informed}, no documento ${c.document}`}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-xs text-muted">Leitura automática indisponível para esta foto: o analista confere nome, CPF e nascimento manualmente.</p>
        );
      })()}
      <button type="button" onClick={useExample} className="text-sm text-brand-ink hover:underline flex items-center gap-1.5 cursor-pointer">
        <Sparkles className="w-4 h-4" /> Usar documento de exemplo (demo)
      </button>
    </div>
  );
};

// ============================ 4. Biometria facial =============================
export const StepBiometrics: React.FC<StepProps> = ({ a, set, errors }) => {
  const bio = a.biometrics;
  const [open, setOpen] = useState(false);
  const [demoCam, setDemoCam] = useState(false);
  const [comparing, setComparing] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const up = (patch: Partial<ProviderApplication['biometrics']>) => set(x => ({ ...x, biometrics: { ...x.biometrics, ...patch } }));

  const onCaptured = (dataUrl: string, method: 'camera' | 'upload' | 'demo') => {
    setOpen(false);
    up({ selfie: { name: 'selfie.jpg', kind: 'image', dataUrl }, similarity: undefined, method, liveness: method === 'upload' ? 'nao_realizada' : 'aprovada' });
    setComparing(true);
  };

  useEffect(() => {
    if (!comparing) return;
    const t = window.setTimeout(() => {
      up({ similarity: 96 + Math.floor(Math.random() * 4) }); // 96–99%
      setComparing(false);
    }, 2200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comparing]);

  return (
    <div className="space-y-5">
      <SectionTitle title="Biometria facial" text="Uma prova de vida rápida para confirmar que é você mesmo. Leva uns 10 segundos." />

      <label className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer ${errors.consent ? 'border-rose-300 bg-rose-50/40' : 'border-line bg-subtle'}`}>
        <input type="checkbox" checked={bio.consent} onChange={e => up({ consent: e.target.checked })} className="mt-0.5 w-4 h-4 accent-[var(--color-brand)]" />
        <span className="text-sm text-ink-soft">
          <strong className="text-ink">Autorizo o uso da minha imagem para verificação de identidade.</strong>
          <span className="block text-xs text-muted mt-1">
            LGPD: a imagem é usada só para comparar com o documento e prevenir fraudes. Fica guardada com segurança e você pode pedir a exclusão a qualquer momento.
          </span>
        </span>
      </label>
      <ErrorText>{errors.consent}</ErrorText>

      {comparing ? (
        <div className="rounded-2xl border border-line p-6 flex flex-col sm:flex-row items-center gap-6" role="status" aria-live="polite">
          <div className="flex items-center gap-3">
            {a.document.front?.dataUrl && <img src={a.document.front.dataUrl} alt="Documento" className="w-28 h-20 object-cover rounded-lg border border-line" />}
            <motion.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity }} className="text-brand-ink font-bold">⇄</motion.span>
            {bio.selfie?.dataUrl && <img src={bio.selfie.dataUrl} alt="Selfie" className="w-20 h-20 object-cover rounded-full border border-line" />}
          </div>
          <p className="text-sm text-ink-soft flex items-center gap-2">
            <span className="w-4 h-4 border-2 border-brand/30 border-t-brand rounded-full animate-spin" /> Comparando com o documento…
          </p>
        </div>
      ) : bio.selfie && bio.similarity ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 flex flex-col sm:flex-row items-center gap-5">
          <img src={bio.selfie.dataUrl} alt="Sua selfie" className="w-24 h-24 rounded-full object-cover border-4 border-white shadow" />
          <div className="flex-1 text-center sm:text-left">
            <p className="text-base font-semibold text-ink flex items-center justify-center sm:justify-start gap-2"><BadgeCheck className="w-5 h-5 text-emerald-600" /> Rosto confere com o documento</p>
            <p className="text-sm text-muted mt-0.5">{bio.similarity}% de similaridade · prova de vida {bio.liveness === 'aprovada' ? 'aprovada' : 'não realizada (selfie enviada)'}</p>
          </div>
          <button type="button" onClick={() => setOpen(true)} disabled={!bio.consent} className="text-sm font-medium text-brand-ink hover:underline cursor-pointer">Refazer</button>
        </motion.div>
      ) : (
        <div className="rounded-2xl border border-line p-6 text-center space-y-4">
          <span className="mx-auto w-16 h-16 rounded-2xl bg-brand-soft flex items-center justify-center"><ScanFace className="w-8 h-8 text-brand-ink" /></span>
          <p className="text-sm text-muted max-w-sm mx-auto">Vamos abrir a câmera frontal. Siga as instruções na tela: centralize o rosto, vire para os lados e pisque.</p>
          <button type="button" disabled={!bio.consent} onClick={() => setOpen(true)} className="px-5 py-3 rounded-xl bg-brand hover:bg-brand-hover text-white font-semibold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
            <ScanFace className="w-4 h-4" /> Iniciar verificação facial
          </button>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
            <input ref={uploadRef} type="file" accept="image/*" capture="user" className="hidden" onChange={async e => {
              const f = e.target.files?.[0]; e.target.value = '';
              if (!f) return;
              const vf = await fileToVerificationFile(f, 640).catch(() => null);
              if (vf?.dataUrl) onCaptured(vf.dataUrl, 'upload');
            }} />
            <button type="button" disabled={!bio.consent} onClick={() => uploadRef.current?.click()} className="text-muted hover:text-ink-soft underline underline-offset-2 cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"><Upload className="w-3.5 h-3.5" /> Sem câmera? Enviar selfie</button>
            <button type="button" disabled={!bio.consent} onClick={() => { setDemoCam(true); setOpen(true); }} className="text-muted hover:text-ink-soft underline underline-offset-2 cursor-pointer disabled:opacity-50">Modo demo</button>
          </div>
        </div>
      )}
      <ErrorText>{errors.selfie}</ErrorText>
      {open && <FaceCapture demo={demoCam} onClose={() => { setOpen(false); setDemoCam(false); }} onCaptured={(d, m) => { setDemoCam(false); onCaptured(d, m); }} />}
    </div>
  );
};

// ============================ 5. Comprovação de experiência ============================
export const StepExperience: React.FC<StepProps> = ({ a, set, errors }) => {
  const x = a.experience;
  const suggested = certificatesFor(a.business.specialties);
  const portfolioRef = useRef<HTMLInputElement>(null);
  const [lightbox, setLightbox] = useState<VerificationFile | null>(null);
  const up = (patch: Partial<ProviderApplication['experience']>) => set(v => ({ ...v, experience: { ...v.experience, ...patch } }));

  const certFor = (type: string) => x.certificates.find(c => c.type === type);
  const setCert = (type: string, patch: Partial<ProviderCertificate>) => {
    const existing = certFor(type);
    up({
      certificates: existing
        ? x.certificates.map(c => (c.type === type ? { ...c, ...patch } : c))
        : [...x.certificates, { id: `c-${Date.now()}`, type, ...patch }],
    });
  };
  const customCerts = x.certificates.filter(c => !suggested.some(s => s.type === c.type));

  return (
    <div className="space-y-6">
      <SectionTitle title="Comprove sua experiência" text="Certificados das suas especialidades, fotos de trabalhos e quem pode recomendar você." />

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-ink">Certificados</h3>
        {suggested.length === 0 && <p className="text-sm text-muted">Escolha as especialidades na etapa 2 para ver os certificados indicados.</p>}
        {suggested.map(s => {
          const c = certFor(s.type);
          const expired = isExpired(c?.expiresAt);
          return (
            <div key={s.type} className={`rounded-xl border p-4 grid sm:grid-cols-[1fr_auto] gap-3 ${expired ? 'border-rose-300 bg-rose-50/40' : 'border-line'}`}>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink flex items-center gap-2 flex-wrap">
                  {s.type}
                  <span className={`text-[11px] px-1.5 py-0.5 rounded-md font-medium ${s.required ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-subtle text-muted border border-line'}`}>{s.required ? 'Obrigatório' : 'Recomendado'}</span>
                  {c?.file && !expired && <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-label="Enviado" />}
                </p>
                <p className="text-xs text-muted mt-0.5">{s.hint}</p>
                {s.expires && (
                  <label className="mt-2 flex items-center gap-2 text-xs text-ink-soft">
                    Válido até
                    <input type="date" value={c?.expiresAt ?? ''} onChange={e => setCert(s.type, { expiresAt: e.target.value })} className="px-2 py-1 border border-line rounded-lg text-sm bg-surface" />
                    {expired && <span className="text-rose-600 font-semibold">Vencido</span>}
                  </label>
                )}
              </div>
              <div className="flex items-center gap-2">
                {c?.file && (
                  <button type="button" onClick={() => setLightbox(c.file!)} className="text-xs text-brand-ink hover:underline cursor-pointer max-w-[160px] truncate">{c.file.name}</button>
                )}
                <label className="px-3 py-2 rounded-lg border border-line bg-surface hover:bg-subtle text-xs font-semibold text-ink-soft cursor-pointer flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" /> {c?.file ? 'Trocar' : 'Enviar'}
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={async e => {
                    const f = e.target.files?.[0]; e.target.value = '';
                    if (f) setCert(s.type, { file: await fileToVerificationFile(f) });
                  }} />
                </label>
              </div>
            </div>
          );
        })}
        {customCerts.map(c => (
          <div key={c.id} className="rounded-xl border border-line p-3 flex items-center justify-between gap-3 text-sm">
            <span className="truncate">{c.type} {c.file ? `· ${c.file.name}` : ''}</span>
            <button type="button" onClick={() => up({ certificates: x.certificates.filter(k => k.id !== c.id) })} aria-label="Remover" className="p-1.5 text-muted hover:text-rose-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
        <label className="inline-flex items-center gap-1.5 text-sm text-brand-ink hover:underline cursor-pointer">
          <Plus className="w-4 h-4" /> Adicionar outro curso ou certificado
          <input type="file" accept="image/*,.pdf" className="hidden" onChange={async e => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (f) up({ certificates: [...x.certificates, { id: `c-${Date.now()}`, type: f.name.replace(/\.\w+$/, ''), file: await fileToVerificationFile(f) }] });
          }} />
        </label>
        <ErrorText>{errors.certificates}</ErrorText>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-ink">Fotos de trabalhos anteriores <span className="text-muted font-normal">({x.portfolio.length}/6)</span></h3>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {x.portfolio.map((p, i) => (
            <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-line group">
              <img src={p.dataUrl} alt={p.name} className="w-full h-full object-cover cursor-zoom-in" onClick={() => setLightbox(p)} />
              <button type="button" onClick={() => up({ portfolio: x.portfolio.filter((_, j) => j !== i) })} aria-label="Remover foto" className="absolute top-1 right-1 p-1 rounded-md bg-black/60 text-white cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
          {x.portfolio.length < 6 && (
            <button type="button" onClick={() => portfolioRef.current?.click()} className="aspect-square rounded-lg border-2 border-dashed border-line-strong bg-subtle hover:bg-hover flex flex-col items-center justify-center gap-1 text-xs text-muted cursor-pointer">
              <Plus className="w-5 h-5" /> Adicionar
            </button>
          )}
        </div>
        <input ref={portfolioRef} type="file" accept="image/*" multiple className="hidden" onChange={async e => {
          const files = Array.from(e.target.files ?? []).slice(0, 6 - x.portfolio.length); e.target.value = '';
          const loaded = await Promise.all(files.map(f => fileToVerificationFile(f, 900).catch(() => null)));
          set(v => ({ ...v, experience: { ...v.experience, portfolio: [...v.experience.portfolio, ...loaded.filter((l): l is VerificationFile => !!l)].slice(0, 6) } }));
        }} />
        <ErrorText>{errors.portfolio}</ErrorText>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-ink">Referências</h3>
        <p className="text-xs text-muted -mt-2">Síndicos ou clientes que podem confirmar seu trabalho (1 ou 2).</p>
        {x.references.map((r, i) => (
          <div key={i} className="grid sm:grid-cols-[1fr_200px_auto] gap-2">
            <input aria-label={`Nome da referência ${i + 1}`} className={inputCls(false)} placeholder="Nome e condomínio" value={r.name} onChange={e => up({ references: x.references.map((k, j) => (j === i ? { ...k, name: e.target.value } : k)) })} />
            <input aria-label={`Telefone da referência ${i + 1}`} className={`${inputCls(false)} font-mono`} inputMode="tel" placeholder="(14) 99999-9999" value={r.phone} onChange={e => up({ references: x.references.map((k, j) => (j === i ? { ...k, phone: maskPhone(e.target.value) } : k)) })} />
            {x.references.length > 1 && (
              <button type="button" onClick={() => up({ references: x.references.filter((_, j) => j !== i) })} aria-label="Remover referência" className="p-2 text-muted hover:text-rose-600 cursor-pointer justify-self-start"><Trash2 className="w-4 h-4" /></button>
            )}
          </div>
        ))}
        {x.references.length < 2 && (
          <button type="button" onClick={() => up({ references: [...x.references, { name: '', phone: '' }] })} className="text-sm text-brand-ink hover:underline flex items-center gap-1.5 cursor-pointer"><Plus className="w-4 h-4" /> Adicionar referência</button>
        )}
        <ErrorText>{errors.references}</ErrorText>
      </section>
      <Lightbox file={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
};

// ======================= 6. Endereço, antecedentes e recebimento =======================
export const StepCompliance: React.FC<StepProps> = ({ a, set, errors }) => {
  const c = a.compliance;
  const up = (patch: Partial<ProviderApplication['compliance']>) => set(x => ({ ...x, compliance: { ...x.compliance, ...patch } }));
  const upPay = (patch: Partial<ProviderApplication['compliance']['payout']>) => up({ payout: { ...c.payout, ...patch } });
  return (
    <div className="space-y-6">
      <SectionTitle title="Endereço, antecedentes e recebimento" text="Documentos finais e para onde vamos transferir seus pagamentos." />
      <div className="grid sm:grid-cols-2 gap-5">
        <FileSlot label="Comprovante de endereço (até 90 dias)" accept="image/*,.pdf" capture value={c.addressProof} onChange={f => up({ addressProof: f })} error={errors.addressProof} />
        <FileSlot label="Certidão de antecedentes criminais" accept="image/*,.pdf" value={c.criminalRecord} onChange={f => up({ criminalRecord: f })} error={errors.criminalRecord} />
      </div>
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-ink">Dados para recebimento</h3>
        <div className="grid grid-cols-2 gap-2 max-w-sm">
          <Chip active={c.payout.kind === 'pix'} onClick={() => upPay({ kind: 'pix' })}>Chave Pix</Chip>
          <Chip active={c.payout.kind === 'banco'} onClick={() => upPay({ kind: 'banco' })}>Conta bancária</Chip>
        </div>
        {c.payout.kind === 'pix' ? (
          <input aria-label="Chave Pix" className={inputCls(!!errors.payout)} placeholder="CPF, e-mail, celular ou chave aleatória" value={c.payout.pixKey} onChange={e => upPay({ pixKey: e.target.value })} />
        ) : (
          <div className="grid sm:grid-cols-3 gap-2">
            <input aria-label="Banco" className={inputCls(!!errors.payout)} placeholder="Banco" value={c.payout.bank} onChange={e => upPay({ bank: e.target.value })} />
            <input aria-label="Agência" className={`${inputCls(!!errors.payout)} font-mono`} inputMode="numeric" placeholder="Agência" value={c.payout.agency} onChange={e => upPay({ agency: e.target.value.replace(/\D/g, '').slice(0, 5) })} />
            <input aria-label="Conta" className={`${inputCls(!!errors.payout)} font-mono`} placeholder="Conta com dígito" value={c.payout.account} onChange={e => upPay({ account: e.target.value.slice(0, 14) })} />
          </div>
        )}
        <p className="text-xs text-muted">Só guardamos os dados para os repasses. Nenhuma integração bancária é feita nesta demonstração.</p>
        <ErrorText>{errors.payout}</ErrorText>
      </section>
    </div>
  );
};

// ================================ 7. Revisão e envio ================================
export const StepReview: React.FC<StepProps & { goTo: (s: number) => void }> = ({ a, set, errors, goTo }) => {
  const [lightbox, setLightbox] = useState<VerificationFile | null>(null);
  const Block: React.FC<{ step: number; children: React.ReactNode }> = ({ step, children }) => (
    <section className="rounded-xl border border-line p-4">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h3 className="text-sm font-semibold text-ink">{step + 1}. {STEPS[step]}</h3>
        <button type="button" onClick={() => goTo(step)} className="text-xs font-semibold text-brand-ink hover:underline flex items-center gap-1 cursor-pointer"><Pencil className="w-3.5 h-3.5" /> Editar</button>
      </div>
      <div className="text-sm text-ink-soft space-y-1">{children}</div>
    </section>
  );
  const Thumb: React.FC<{ f?: VerificationFile; round?: boolean }> = ({ f, round }) =>
    f?.dataUrl ? <img src={f.dataUrl} alt={f.name} onClick={() => setLightbox(f)} className={`h-16 object-cover border border-line cursor-zoom-in bg-white ${round ? 'w-16 rounded-full' : 'w-24 rounded-md'}`} />
      : f ? <span className="text-xs text-muted">{f.name}</span> : <span className="text-xs text-rose-600">faltando</span>;

  return (
    <div className="space-y-4">
      <SectionTitle title="Revise e envie" text="Confira tudo. Você pode editar qualquer bloco antes de enviar." />
      <Block step={0}>
        <p><strong className="text-ink">{a.personal.fullName}</strong> · CPF {a.personal.cpf}</p>
        <p>Nascimento {brDate(a.personal.birthDate)} · {a.personal.phone} {a.personal.phoneVerified && <CheckCircle2 className="inline w-3.5 h-3.5 text-emerald-600" />} · {a.personal.email}</p>
      </Block>
      <Block step={1}>
        <p>{a.business.kind === 'empresa' ? `Empresa · ${a.business.companyName} · CNPJ ${a.business.cnpj}` : `Pessoa física/MEI${a.business.cnpj ? ` · CNPJ ${a.business.cnpj}` : ''}`}</p>
        <p>{a.business.specialties.map(specialtyLabel).join(', ')} · {a.business.cities} ({a.business.radiusKm} km) · {a.business.yearsExperience} anos</p>
      </Block>
      <Block step={2}><div className="flex gap-2 items-center"><Thumb f={a.document.front} /><Thumb f={a.document.back} /><span className="text-xs">{a.document.type.toUpperCase()} · {a.document.legibility === 'ok' ? 'legível ✓' : 'verificar'}</span></div></Block>
      <Block step={3}><div className="flex gap-3 items-center"><Thumb f={a.biometrics.selfie} round /><span>{a.biometrics.similarity ? `${a.biometrics.similarity}% de similaridade` : 'não realizada'}</span></div></Block>
      <Block step={4}>
        <p>{a.experience.certificates.filter(c => c.file).map(c => c.type).join(', ') || 'Nenhum certificado'}</p>
        <p>{a.experience.portfolio.length} foto(s) de trabalhos · {a.experience.references.filter(r => r.name).length} referência(s)</p>
      </Block>
      <Block step={5}>
        <p>Comprovante de endereço {a.compliance.addressProof ? '✓' : '—'} · Antecedentes {a.compliance.criminalRecord ? '✓' : '—'}</p>
        <p>Recebimento: {a.compliance.payout.kind === 'pix' ? `Pix ${a.compliance.payout.pixKey}` : `${a.compliance.payout.bank} · ag. ${a.compliance.payout.agency} · conta ${a.compliance.payout.account}`}</p>
      </Block>

      <label className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer ${errors.terms ? 'border-rose-300 bg-rose-50/40' : 'border-line bg-subtle'}`}>
        <input type="checkbox" checked={a.termsAccepted} onChange={e => set(x => ({ ...x, termsAccepted: e.target.checked }))} className="mt-0.5 w-4 h-4 accent-[var(--color-brand)]" />
        <span className="text-sm text-ink-soft">
          Li e aceito os <strong className="text-ink">Termos do Prestador</strong>, incluindo a <strong className="text-ink">taxa de 12% da Indispense Fix sobre cada serviço concluído</strong>, descontada do valor que recebo, e a política de privacidade (LGPD).
        </span>
      </label>
      <ErrorText>{errors.terms}</ErrorText>
      <p className="text-xs text-muted flex items-start gap-1.5"><ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" /> Seus documentos são usados apenas para a verificação. A análise leva até 2 dias úteis.</p>
      <Lightbox file={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
};

// ============================ preenchimento de exemplo ============================
/** "Preencher com exemplo (demo)" de cada etapa — CPF/CNPJ fictícios válidos */
export const demoFill = (step: number, a: ProviderApplication): ProviderApplication => {
  const name = a.personal.fullName || 'Ana Beatriz Rocha';
  if (step === 0) return { ...a, personal: { fullName: name, cpf: a.personal.cpf || '153.509.460-56', birthDate: a.personal.birthDate || '1993-08-20', phone: a.personal.phone || '(14) 99777-3030', phoneVerified: true, email: a.personal.email || `ana.rocha.${Date.now().toString().slice(-4)}@demo.indispensefix.com.br` } };
  if (step === 1) return { ...a, business: { ...a.business, kind: 'mei', specialties: a.business.specialties.length ? a.business.specialties : ['eletrica'], cities: a.business.cities || 'Marília, Garça', yearsExperience: a.business.yearsExperience || 7 } };
  if (step === 2) { const d = demoDocument(name, a.personal.cpf, a.document.type, a.personal.birthDate || undefined); return { ...a, document: { ...a.document, front: d.front, back: d.back, legibility: 'ok', ocr: d.ocr } }; }
  if (step === 3) return { ...a, biometrics: { consent: true, selfie: DEMO_SELFIE, similarity: 98, liveness: 'aprovada', method: 'demo' } };
  if (step === 4) {
    const year = new Date().getFullYear() + 1;
    const certs = certificatesFor(a.business.specialties).filter(c => c.required || c.type.startsWith('NR')).map((c, i) => ({
      id: `c-demo-${i}`, type: c.type, expiresAt: c.expires ? `${year}-06-30` : undefined, file: demoCertificate(c.type, name, `30/06/${year}`),
    }));
    return {
      ...a,
      experience: {
        certificates: certs.length ? certs : [{ id: 'c-demo', type: 'Curso técnico', file: demoCertificate('Curso técnico', name, 'indeterminado') }],
        portfolio: [demoWork('Quadro de distribuição', 210, 'painel'), demoWork('Iluminação da garagem', 40, 'painel'), demoWork('Pintura do hall', 25, 'parede')],
        references: [{ name: 'Síndica Renata Alves (Cond. Jardim Europa)', phone: '(14) 99876-1020' }],
      },
    };
  }
  if (step === 5) return {
    ...a,
    compliance: {
      addressProof: demoPaper('Comprovante de endereço', [name, 'Rua das Acácias, 120 — Marília/SP']),
      criminalRecord: demoPaper('Certidão de antecedentes', [name, 'NADA CONSTA (exemplo)']),
      payout: { ...a.compliance.payout, kind: 'pix', pixKey: a.compliance.payout.pixKey || a.personal.email || 'pix@exemplo.com' },
    },
  };
  return a;
};

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Building2, Wrench, ArrowRight, ArrowLeft, Eye, EyeOff, ShieldCheck, AlertCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { UserRole, ContractorUser } from '../../types';
import { ProviderOnboarding } from '../onboarding/ProviderOnboarding';
import { AuthVisualPanel } from './AuthVisualPanel';
import { maskCNPJ, maskPhone, isValidCNPJ, isValidEmail, isValidPhone } from '../../lib/verification';
import { focusFirstError } from '../../lib/focusFirstError';

interface RegisterViewProps {
  onGoToLogin: () => void;
  onSuccess: (role?: UserRole) => void;
}

type Errors = Partial<Record<'managerName' | 'condoName' | 'cnpj' | 'email' | 'phone' | 'password' | 'confirm' | 'terms', string>>;

const PROPERTY_TYPES = ['Condomínio residencial (prédio)', 'Condomínio de casas', 'Condomínio comercial'] as const;
const POSITIONS: ContractorUser['position'][] = ['Síndico(a) Profissional', 'Síndico(a) Morador', 'Administradora', 'Gerente Predial'];

export const RegisterView: React.FC<RegisterViewProps> = ({ onGoToLogin, onSuccess }) => {
  const { registerContractor } = useApp();
  const [mode, setMode] = useState<'sindico' | 'prestador'>('sindico');

  const [managerName, setManagerName] = useState('');
  const [condoName, setCondoName] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [propertyType, setPropertyType] = useState<(typeof PROPERTY_TYPES)[number]>(PROPERTY_TYPES[0]);
  const [position, setPosition] = useState<ContractorUser['position']>('Síndico(a) Profissional');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false); // nunca pré-marcado
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);

  // "Sou prestador": cadastro completo com verificação de identidade (assistente em etapas)
  if (mode === 'prestador') {
    return <ProviderOnboarding onExit={() => setMode('sindico')} onSubmitted={() => onSuccess('provider')} />;
  }

  const validate = (): Errors => {
    const e: Errors = {};
    if (managerName.trim().split(/\s+/).length < 2) e.managerName = 'Informe nome e sobrenome.';
    if (condoName.trim().length < 3) e.condoName = 'Informe o nome do condomínio.';
    if (!isValidCNPJ(cnpj)) e.cnpj = 'CNPJ inválido. Confira os 14 números.';
    if (!isValidEmail(email)) e.email = 'E-mail inválido.';
    if (!isValidPhone(phone)) e.phone = 'Celular inválido. Use DDD + 9 dígitos.';
    if (password.length < 8 || !/\d/.test(password) || !/[a-zA-Z]/.test(password)) e.password = 'A senha precisa de 8+ caracteres, com letras e números.';
    if (confirm !== password) e.confirm = 'As senhas não são iguais.';
    if (!agreeTerms) e.terms = 'Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.';
    return e;
  };

  const clear = (k: keyof Errors) => errors[k] && setErrors(x => ({ ...x, [k]: undefined }));

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.values(e).some(Boolean)) {
      toast.error('Confira os campos destacados.');
      focusFirstError();
      return;
    }
    setLoading(true);
    window.setTimeout(() => {
      registerContractor({
        name: managerName.trim(),
        email: email.trim(),
        phone,
        document: cnpj,
        condoName: condoName.trim(),
        condoAddress: 'Marília - SP',
        condoUnits: 80,
        condoBlocks: 2,
        position,
        companyGroup: condoName.trim(),
        corporateUnits: [{
          id: 'unit-reg-1',
          name: condoName.trim(),
          type: propertyType.includes('casas') ? 'condo_casas' : propertyType.includes('comercial') ? 'condo_comercial' : 'condo_residencial',
          address: 'Marília - SP',
          code: 'COND-01',
        }],
      }, password);
      toast.success('Conta criada', { description: 'Bem-vindo(a) à Indispense Fix.' });
      onSuccess('contractor');
    }, 700);
  };

  const input = (invalid?: string) =>
    `w-full px-3.5 py-2.5 text-[15px] bg-surface border rounded-xl text-ink placeholder:text-faint transition-[border-color,box-shadow] focus:outline-none focus:ring-4 ${
      invalid ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : 'border-line hover:border-line-strong focus:border-brand focus:ring-brand/15'
    }`;
  const Err: React.FC<{ id: string; msg?: string }> = ({ id, msg }) =>
    msg ? <p id={id} role="alert" className="mt-1.5 text-sm text-rose-600 flex items-start gap-1.5"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {msg}</p> : null;
  const Label: React.FC<{ htmlFor: string; children: React.ReactNode }> = ({ htmlFor, children }) => (
    <label htmlFor={htmlFor} className="block text-sm font-semibold text-ink-soft mb-1.5">{children}</label>
  );

  return (
    <div className="min-h-dvh w-full flex flex-col lg:flex-row bg-surface">
      <AuthVisualPanel
        title="Cuide do seu condomínio com quem entende."
        subtitle="Crie a conta do condomínio em 1 minuto e peça o primeiro serviço hoje."
      />

      <div className="flex-1 lg:w-1/2 flex flex-col items-center justify-center px-5 py-8 sm:p-12">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.2, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-lg space-y-6">
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={onGoToLogin} className="text-sm text-muted hover:text-ink flex items-center gap-1.5 cursor-pointer">
              <ArrowLeft className="w-4 h-4" /> Já tenho conta
            </button>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-bold text-ink tracking-tight">Criar conta</h2>
            <p className="text-sm text-muted">Escolha como você vai usar a Indispense Fix.</p>
          </div>

          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de conta">
            <button type="button" role="radio" aria-checked="true" className="p-3.5 rounded-xl border border-brand bg-brand-soft ring-1 ring-brand text-left cursor-default">
              <span className="flex items-center gap-2 text-sm font-semibold text-ink"><Building2 className="w-4 h-4 text-brand-ink" /> Síndico / condomínio</span>
              <span className="block text-xs text-muted mt-0.5">Contratar serviços</span>
            </button>
            <button type="button" role="radio" aria-checked="false" onClick={() => setMode('prestador')} className="group p-3.5 rounded-xl border border-line bg-surface hover:border-brand text-left cursor-pointer transition-colors">
              <span className="flex items-center gap-2 text-sm font-semibold text-ink"><Wrench className="w-4 h-4 text-muted group-hover:text-brand-ink" /> Sou prestador <ArrowRight className="w-3.5 h-3.5 ml-auto text-brand-ink" /></span>
              <span className="block text-xs text-muted mt-0.5">Cadastro com verificação</span>
            </button>
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate autoComplete="on">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="rg-name">Seu nome</Label>
                <input id="rg-name" name="name" autoComplete="name" className={input(errors.managerName)} value={managerName} aria-invalid={!!errors.managerName} aria-describedby={errors.managerName ? 'rg-name-err' : undefined}
                  onChange={e => { setManagerName(e.target.value); clear('managerName'); }} placeholder="Nome e sobrenome" />
                <Err id="rg-name-err" msg={errors.managerName} />
              </div>
              <div>
                <Label htmlFor="rg-condo">Nome do condomínio</Label>
                <input id="rg-condo" name="organization" autoComplete="organization" className={input(errors.condoName)} value={condoName} aria-invalid={!!errors.condoName} aria-describedby={errors.condoName ? 'rg-condo-err' : undefined}
                  onChange={e => { setCondoName(e.target.value); clear('condoName'); }} placeholder="Ex.: Edifício Mirante" />
                <Err id="rg-condo-err" msg={errors.condoName} />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="rg-cnpj">CNPJ do condomínio</Label>
                <input id="rg-cnpj" name="cnpj" autoComplete="off" inputMode="numeric" className={`${input(errors.cnpj)} font-mono`} value={cnpj} aria-invalid={!!errors.cnpj} aria-describedby={errors.cnpj ? 'rg-cnpj-err' : undefined}
                  onChange={e => { setCnpj(maskCNPJ(e.target.value)); clear('cnpj'); }} placeholder="00.000.000/0000-00" />
                <Err id="rg-cnpj-err" msg={errors.cnpj} />
              </div>
              <div>
                <Label htmlFor="rg-type">Tipo</Label>
                <select id="rg-type" name="property-type" autoComplete="off" className={`${input()} cursor-pointer`} value={propertyType} onChange={e => setPropertyType(e.target.value as typeof propertyType)}>
                  {PROPERTY_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="rg-email">E-mail</Label>
                <input id="rg-email" name="email" type="email" autoComplete="email" inputMode="email" className={input(errors.email)} value={email} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'rg-email-err' : undefined}
                  onChange={e => { setEmail(e.target.value); clear('email'); }} placeholder="voce@condominio.com.br" />
                <Err id="rg-email-err" msg={errors.email} />
              </div>
              <div>
                <Label htmlFor="rg-phone">Celular / WhatsApp</Label>
                <input id="rg-phone" name="tel" type="tel" autoComplete="tel" inputMode="tel" className={`${input(errors.phone)} font-mono`} value={phone} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'rg-phone-err' : undefined}
                  onChange={e => { setPhone(maskPhone(e.target.value)); clear('phone'); }} placeholder="(14) 99999-9999" />
                <Err id="rg-phone-err" msg={errors.phone} />
              </div>
            </div>

            <div>
              <Label htmlFor="rg-position">Sua função</Label>
              <select id="rg-position" name="organization-title" autoComplete="organization-title" className={`${input()} cursor-pointer`} value={position} onChange={e => setPosition(e.target.value as ContractorUser['position'])}>
                {POSITIONS.map(p => <option key={p}>{p}</option>)}
              </select>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="rg-pw">Senha</Label>
                <div className="relative">
                  <input id="rg-pw" name="new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" className={`${input(errors.password)} pr-11`} value={password} aria-invalid={!!errors.password} aria-describedby={errors.password ? 'rg-pw-err' : 'rg-pw-hint'}
                    onChange={e => { setPassword(e.target.value); clear('password'); }} />
                  <button type="button" onClick={() => setShowPassword(s => !s)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg text-faint hover:text-ink-soft cursor-pointer">
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password ? <Err id="rg-pw-err" msg={errors.password} /> : <p id="rg-pw-hint" className="mt-1.5 text-xs text-muted">8+ caracteres, com letras e números</p>}
              </div>
              <div>
                <Label htmlFor="rg-confirm">Confirme a senha</Label>
                <input id="rg-confirm" name="confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" className={input(errors.confirm)} value={confirm} aria-invalid={!!errors.confirm} aria-describedby={errors.confirm ? 'rg-confirm-err' : undefined}
                  onChange={e => { setConfirm(e.target.value); clear('confirm'); }} />
                <Err id="rg-confirm-err" msg={errors.confirm} />
              </div>
            </div>

            <div>
              <label className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer ${errors.terms ? 'border-rose-300 bg-rose-50/40' : 'border-line'}`}>
                <input type="checkbox" name="terms" checked={agreeTerms} aria-invalid={!!errors.terms}
                  onChange={e => { setAgreeTerms(e.target.checked); clear('terms'); }} className="mt-0.5 w-4 h-4 accent-[var(--color-brand)]" />
                <span className="text-sm text-ink-soft">Li e aceito os <strong className="text-ink">Termos de Uso</strong> e a <strong className="text-ink">Política de Privacidade (LGPD)</strong>.</span>
              </label>
              <Err id="rg-terms-err" msg={errors.terms} />
            </div>

            <motion.button type="submit" disabled={loading} whileHover={loading ? undefined : { y: -1 }} whileTap={loading ? undefined : { scale: 0.985 }}
              className="group w-full flex justify-center items-center gap-2 py-3.5 px-4 rounded-xl text-[15px] font-semibold text-white bg-brand hover:bg-brand-hover shadow-lg shadow-brand/25 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 transition-[background-color,box-shadow] cursor-pointer disabled:cursor-wait disabled:opacity-90">
              {loading ? <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Criando conta…</> : <>Criar conta do condomínio <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" /></>}
            </motion.button>
          </form>

          <p className="flex items-center justify-center gap-1.5 text-xs text-faint">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Conexão segura · dados protegidos conforme a LGPD
          </p>
          <p className="lg:hidden text-center text-xs text-faint">© 2026 Indispense Fix · Projeto acadêmico – Unimar</p>
        </motion.div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Lock, User, ArrowRight, Eye, EyeOff, Building2, Wrench, LayoutDashboard, ShieldCheck, AlertCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AuthVisualPanel } from './AuthVisualPanel';
import { UserRole } from '../../types';

interface LoginViewProps {
  onGoToRegister: () => void;
  onSuccess: (role?: UserRole) => void;
}

const DEMO_PROFILES: Array<{ role: UserRole; label: string; hint: string; Icon: React.ElementType }> = [
  { role: 'contractor', label: 'Síndico', hint: 'Pedir serviços', Icon: Building2 },
  { role: 'provider', label: 'Prestador', hint: 'Atender chamados', Icon: Wrench },
  { role: 'admin', label: 'Admin', hint: 'Gerenciar', Icon: LayoutDashboard },
];

type FieldErrors = { identifier?: string; password?: string };

const validate = (identifier: string, password: string): FieldErrors => {
  const e: FieldErrors = {};
  const id = identifier.trim();
  if (!id) e.identifier = 'Informe seu usuário ou e-mail.';
  else if (id.includes('@') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id) && !/^[^\s@]+@\d+$/.test(id)) {
    e.identifier = 'E-mail inválido. Confira o formato (ex.: nome@empresa.com.br).';
  }
  if (!password) e.password = 'Informe sua senha.';
  return e;
};

// ---------------------------------------------------------------------------
// Tela de login
// ---------------------------------------------------------------------------
export const LoginView: React.FC<LoginViewProps> = ({ onGoToRegister, onSuccess }) => {
  const { login, loginAsDemo } = useApp();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isLoading, setIsLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<UserRole | null>(null);
  const idRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);
  const busy = isLoading || !!demoLoading;

  // pré-carrega a cena 3D da boas-vindas enquanto a pessoa digita (em máquina lenta ela não chega atrasada)
  useEffect(() => {
    const t = window.setTimeout(() => { import('../welcome/WelcomeScene').catch(() => undefined); }, 600);
    return () => window.clearTimeout(t);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const v = validate(identifier, password);
    setErrors(v);
    if (v.identifier || v.password) {
      (v.identifier ? idRef : pwRef).current?.focus();
      toast.error('Confira os campos destacados.');
      return;
    }

    setIsLoading(true);
    window.setTimeout(async () => {
      const res = await login(identifier, password);
      if (res.success) {
        toast.success('Login realizado', { description: 'Abrindo seu painel…' });
        onSuccess(res.role);
      } else {
        setIsLoading(false);
        const msg = res.message || 'Usuário ou senha incorretos.';
        setErrors({ password: msg });
        pwRef.current?.select();
        toast.error('Não foi possível entrar', { description: msg });
      }
    }, 650);
  };

  const enterAsDemo = (role: UserRole, label: string) => {
    if (busy) return;
    setDemoLoading(role);
    window.setTimeout(async () => {
      await loginAsDemo(role);
      toast.success(`Entrando como ${label}`, { description: 'Conta de demonstração' });
      onSuccess(role);
    }, 250);
  };

  const inputCls = (invalid: boolean) =>
    `auth-input w-full pl-10 py-3 text-[15px] bg-surface border rounded-xl text-ink placeholder:text-faint transition-[border-color,box-shadow] focus:outline-none focus:ring-4 ${
      invalid ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : 'border-line hover:border-line-strong focus:border-brand focus:ring-brand/15'
    }`;

  const fieldError = (id: string, msg?: string) =>
    msg ? (
      <motion.p id={id} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="text-sm text-rose-600 flex items-start gap-1.5" role="alert">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {msg}
      </motion.p>
    ) : null;

  return (
    <div className="min-h-dvh w-full flex flex-col lg:flex-row bg-surface">
      <AuthVisualPanel />

      <div className="flex-1 lg:w-1/2 flex flex-col items-center justify-center px-5 py-8 sm:p-12 lg:p-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md space-y-7"
        >
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-bold text-ink tracking-tight">Acesse sua conta</h2>
            <p className="text-sm text-muted">Para síndicos, administradoras e prestadores credenciados.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="login-id" className="block text-sm font-semibold text-ink-soft">Usuário ou e-mail</label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-faint pointer-events-none" />
                <input
                  ref={idRef}
                  id="login-id"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  disabled={busy}
                  onChange={e => { setIdentifier(e.target.value); if (errors.identifier) setErrors(x => ({ ...x, identifier: undefined })); }}
                  placeholder="nome.sobrenome ou e-mail"
                  aria-invalid={!!errors.identifier}
                  aria-describedby={errors.identifier ? 'login-id-err' : undefined}
                  className={`${inputCls(!!errors.identifier)} pr-4`}
                />
              </div>
              {fieldError('login-id-err', errors.identifier)}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-pw" className="block text-sm font-semibold text-ink-soft">Senha</label>
                <button
                  type="button"
                  onClick={() => toast.info('Recuperação de senha', { description: 'Enviamos as instruções para o e-mail cadastrado.' })}
                  className="text-sm text-muted hover:text-brand-ink hover:underline underline-offset-2 cursor-pointer"
                >
                  Esqueceu a senha?
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-faint pointer-events-none" />
                <input
                  ref={pwRef}
                  id="login-pw"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  disabled={busy}
                  onChange={e => { setPassword(e.target.value); if (errors.password) setErrors(x => ({ ...x, password: undefined })); }}
                  placeholder="Sua senha"
                  aria-invalid={!!errors.password}
                  aria-describedby={errors.password ? 'login-pw-err' : undefined}
                  className={`${inputCls(!!errors.password)} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(s => !s)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg text-faint hover:text-ink-soft hover:bg-subtle transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldError('login-pw-err', errors.password)}
            </div>

            <motion.button
              type="submit"
              disabled={busy}
              whileHover={busy ? undefined : { y: -1 }}
              whileTap={busy ? undefined : { scale: 0.985 }}
              className="group w-full flex justify-center items-center gap-2 py-3.5 px-4 rounded-xl text-[15px] font-semibold text-white bg-brand hover:bg-brand-hover shadow-lg shadow-brand/25 hover:shadow-brand/35 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 transition-[background-color,box-shadow] cursor-pointer disabled:cursor-wait disabled:opacity-90"
            >
              {isLoading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  Entrando…
                </>
              ) : (
                <>
                  Entrar
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </motion.button>
          </form>

          <div className="space-y-3">
            <div className="flex items-center gap-3 text-xs text-faint">
              <span className="h-px flex-1 bg-line" /> ou experimente como <span className="h-px flex-1 bg-line" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {DEMO_PROFILES.map(({ role, label, hint, Icon }) => {
                const loading = demoLoading === role;
                return (
                  <motion.button
                    key={role}
                    type="button"
                    disabled={busy}
                    onClick={() => enterAsDemo(role, label)}
                    whileHover={busy ? undefined : { y: -2 }}
                    whileTap={busy ? undefined : { scale: 0.97 }}
                    className="group p-3 rounded-xl border border-line bg-surface hover:border-brand hover:bg-brand-soft hover:shadow-sm text-center transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-60"
                  >
                    <span className="mx-auto mb-1.5 w-8 h-8 rounded-lg bg-subtle group-hover:bg-surface flex items-center justify-center transition-colors">
                      {loading
                        ? <span className="w-4 h-4 border-2 border-brand/30 border-t-brand rounded-full animate-spin" />
                        : <Icon className="w-4 h-4 text-muted group-hover:text-brand-ink transition-colors" />}
                    </span>
                    <span className="text-sm font-semibold text-ink block">{label}</span>
                    <span className="text-xs text-muted block">{hint}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          <div className="pt-5 border-t border-line text-center space-y-3">
            <p className="text-sm text-muted">
              Ainda não tem acesso?{' '}
              <button type="button" onClick={onGoToRegister} className="font-semibold text-brand-ink hover:underline underline-offset-2 cursor-pointer">
                Cadastrar condomínio ou prestador
              </button>
            </p>
            <p className="flex items-center justify-center gap-1.5 text-xs text-faint">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Conexão segura · dados protegidos conforme a LGPD
            </p>
          </div>

          <p className="lg:hidden text-center text-xs text-faint">© 2026 Indispense Fix · Projeto acadêmico – Unimar</p>
        </motion.div>
      </div>
    </div>
  );
};

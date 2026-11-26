import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { HephaestusLogo } from './HephaestusLogo';
import { Bell, MessageSquare, LogOut, ChevronDown, Settings, HelpCircle, RotateCcw, Wrench, Building2, Lock } from 'lucide-react';
import { ContractorUser, ProviderUser } from '../../types';
import { AccountSettingsModal } from './AccountSettingsModal';
import { pendingVerificationCount } from '../admin/VerificationQueue';
import { openDisputeCount } from '../admin/DisputesPanel';
import { HelpCenterModal } from './HelpCenterModal';

interface NavbarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  onOpenSpecsModal: () => void;
  onOpenAuth: () => void;
  onOpenVirtualAssistant?: () => void;
}

const NAV = {
  admin: [
    { id: 'overview', label: 'Visão geral' },
    { id: 'escrow', label: 'Pagamentos' },
    { id: 'gateway', label: 'Gateway' },
    { id: 'verifications', label: 'Verificações' },
    { id: 'disputes', label: 'Contestações' },
    { id: 'jobs', label: 'Pedidos' },
    { id: 'providers', label: 'Prestadores' },
    { id: 'condos', label: 'Condomínios' },
  ],
  contractor: [
    { id: 'search', label: 'Novo chamado' },
    { id: 'tracking', label: 'Ordens ativas' },
    { id: 'jobs', label: 'Histórico' },
  ],
  provider: [
    { id: 'requests', label: 'Pedidos' },
    { id: 'services', label: 'Meus serviços' },
    { id: 'schedule', label: 'Agenda' },
    { id: 'financial', label: 'Financeiro' },
  ],
} as const;

/** admin: estes itens ficam dentro do "Mais ▾" no menu do topo */
const MORE_IDS = new Set<string>(['escrow', 'gateway', 'providers', 'condos']);

const ROLE_LABEL ={ admin: 'Administrador', contractor: 'Síndico', provider: 'Prestador' } as const;

const timeAgo = (iso: string) => {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};

export const Navbar: React.FC<NavbarProps> = ({ currentTab, onTabChange }) => {
  const {
    currentUser,
    currentRole,
    unreadNotifsCount,
    notifications,
    markNotificationAsRead,
    clearAllNotifications,
    logout,
    openNegotiationChat,
    setTrackedJobId,
    resetDemo,
    switchDemoView,
    verifications,
    allProviders,
    jobs,
  } = useApp();

  // menu "Mais" do admin
  const [showMore, setShowMore] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showMore) return;
    const onDown = (e: MouseEvent) => { if (moreRef.current && !moreRef.current.contains(e.target as Node)) setShowMore(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowMore(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [showMore]);

  // prestador com cadastro em análise: só "Pedidos" (com a tela de status) fica liberado
  const me = currentRole === 'provider' ? allProviders.find(p => p.id === currentUser?.id) : undefined;
  const providerPending = !!me?.verificationStatus && me.verificationStatus !== 'aprovado';
  const isLocked = (id: string) => providerPending && id !== 'requests';

  // contador de cadastros aguardando análise (aba "Verificações" do admin)
  const pendingVerifications = currentRole === 'admin' ? pendingVerificationCount(verifications) : 0;
  const openDisputes = currentRole === 'admin' ? openDisputeCount(jobs) : 0;
  const badgeFor = (id: string) => {
    const n = id === 'verifications' ? pendingVerifications : id === 'disputes' ? openDisputes : 0;
    return n > 0 ? (
      <span className={`ml-1.5 inline-flex min-w-[18px] h-[18px] px-1 items-center justify-center rounded-full text-white text-[11px] font-semibold leading-none align-middle ${id === 'disputes' ? 'bg-amber-500' : 'bg-brand'}`} aria-label={`${n} pendentes`}>
        {n}
      </span>
    ) : null;
  };

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // "Pulo" do sino quando chega notificação nova
  const [bumpKey, setBumpKey] = useState(0);
  const prevUnread = useRef(unreadNotifsCount);
  useEffect(() => {
    if (unreadNotifsCount > prevUnread.current) setBumpKey(k => k + 1);
    prevUnread.current = unreadNotifsCount;
  }, [unreadNotifsCount]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setShowNotifs(false);
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setShowMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setShowNotifs(false); setShowMenu(false); }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!currentUser) return null;

  const navItems = NAV[currentRole];
  const homeTab = navItems[0].id;

  const initials = (() => {
    const parts = currentUser.name.trim().split(/\s+/);
    return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : currentUser.name.slice(0, 2)).toUpperCase();
  })();

  const subtitle =
    currentRole === 'contractor'
      ? (currentUser as ContractorUser).condoName?.replace(/^Condom[ií]nio\s+/i, '') || 'Condomínio'
      : currentRole === 'provider'
        ? (currentUser as ProviderUser).tradeName || 'Prestador'
        : 'Administração da plataforma';

  const openNotification = (id: string, jobId?: string) => {
    markNotificationAsRead(id);
    setShowNotifs(false);
    if (!jobId) return;
    if (currentRole === 'contractor') {
      setTrackedJobId(jobId);
      onTabChange('tracking');
    } else {
      onTabChange(currentRole === 'admin' ? 'jobs' : 'requests');
    }
  };

  const confirmReset = () => {
    setShowMenu(false);
    if (window.confirm('Resetar a demonstração? Todos os pedidos e mensagens voltam ao estado inicial.')) {
      resetDemo();
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-surface/95 backdrop-blur border-b border-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 h-16">
          <div className="flex items-center gap-4 xl:gap-6 min-w-0">
            <button onClick={() => onTabChange(homeTab)} className="shrink-0 cursor-pointer" aria-label="Ir para o início">
              <span className="sm:hidden"><HephaestusLogo size="sm" variant="dark" /></span>
              <span className="hidden sm:inline"><HephaestusLogo size="md" variant="dark" /></span>
            </button>

            {/* admin: 4 itens principais + "Mais ▾" — nunca sobrepõe o sino/usuário */}
            <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 min-w-0" aria-label="Principal">
              {navItems.filter(item => !MORE_IDS.has(item.id) || currentRole !== 'admin').map(item => {
                const active = currentTab === item.id;
                return (
                  isLocked(item.id) ? (
                    <span key={item.id} className="relative group shrink-0">
                      <button
                        type="button"
                        disabled
                        aria-disabled="true"
                        aria-describedby={`tip-${item.id}`}
                        className="px-2.5 xl:px-3 py-2 text-sm rounded-lg whitespace-nowrap text-faint cursor-not-allowed flex items-center gap-1.5"
                      >
                        <Lock className="w-3.5 h-3.5" /> {item.label}
                      </button>
                      <span id={`tip-${item.id}`} role="tooltip" className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-full mt-1.5 px-2.5 py-1.5 rounded-lg bg-ink text-white text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity z-50">
                        Disponível após aprovação
                      </span>
                    </span>
                  ) : (
                  <button
                    key={item.id}
                    onClick={() => onTabChange(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`px-2.5 xl:px-3 py-2 text-sm rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active ? 'text-ink font-semibold bg-subtle' : 'text-muted hover:text-ink hover:bg-subtle'
                    }`}
                  >
                    {item.label}{badgeFor(item.id)}
                  </button>
                  )
                );
              })}
              {currentRole === 'admin' && (
                <div className="relative shrink-0" ref={moreRef}>
                  {(() => {
                    const activeMore = navItems.find(i => MORE_IDS.has(i.id) && i.id === currentTab);
                    return (
                      <button
                        type="button"
                        onClick={() => setShowMore(v => !v)}
                        aria-haspopup="menu"
                        aria-expanded={showMore}
                        className={`px-2.5 xl:px-3 py-2 text-sm rounded-lg whitespace-nowrap flex items-center gap-1 transition-colors cursor-pointer ${
                          activeMore ? 'text-ink font-semibold bg-subtle' : 'text-muted hover:text-ink hover:bg-subtle'
                        }`}
                      >
                        {activeMore ? activeMore.label : 'Mais'} <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showMore ? 'rotate-180' : ''}`} />
                      </button>
                    );
                  })()}
                  {showMore && (
                    <div role="menu" className="absolute left-0 top-full mt-2 w-52 bg-surface rounded-xl shadow-xl border border-line p-1.5 z-50 anim-pop">
                      {navItems.filter(i => MORE_IDS.has(i.id)).map(i => (
                        <button
                          key={i.id}
                          role="menuitem"
                          onClick={() => { setShowMore(false); onTabChange(i.id); }}
                          className={`w-full text-left px-3 py-2 rounded-lg text-sm cursor-pointer ${currentTab === i.id ? 'bg-subtle text-ink font-semibold' : 'text-ink-soft hover:bg-subtle'}`}
                        >
                          {i.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {currentRole === 'contractor' && (
              <button
                onClick={() => openNegotiationChat()}
                className="p-2.5 text-muted hover:text-ink hover:bg-subtle rounded-lg transition-colors cursor-pointer"
                aria-label="Negociar com prestador"
                title="Negociar com prestador"
              >
                <MessageSquare className="w-5 h-5" />
              </button>
            )}

            {/* Notificações */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => setShowNotifs(v => !v)}
                className="p-2.5 text-muted hover:text-ink hover:bg-subtle rounded-lg relative transition-colors cursor-pointer"
                aria-label={`Notificações${unreadNotifsCount ? ` (${unreadNotifsCount} não lidas)` : ''}`}
              >
                <Bell key={bumpKey} className={`w-5 h-5 ${bumpKey ? 'anim-bump' : ''}`} />
                {unreadNotifsCount > 0 && (
                  <span
                    key={`c${bumpKey}`}
                    className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-brand text-white text-[11px] font-semibold leading-[18px] text-center ring-2 ring-white anim-pop"
                  >
                    {unreadNotifsCount > 9 ? '9+' : unreadNotifsCount}
                  </span>
                )}
              </button>

              {showNotifs && (
                <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-sm bg-surface rounded-xl shadow-xl border border-line overflow-hidden z-50 anim-pop">
                  <div className="px-4 py-3 border-b border-line flex items-center justify-between">
                    <span className="font-semibold text-sm text-ink">Notificações</span>
                    {unreadNotifsCount > 0 && (
                      <button onClick={clearAllNotifications} className="text-xs text-brand-ink hover:underline font-medium cursor-pointer">
                        Marcar todas como lidas
                      </button>
                    )}
                  </div>
                  <div className="max-h-96 overflow-y-auto divide-y divide-line">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-sm text-muted">Nenhuma notificação por enquanto.</p>
                    ) : (
                      notifications.map(n => (
                        <button
                          key={n.id}
                          onClick={() => openNotification(n.id, n.linkJobId)}
                          className={`w-full p-4 text-left transition-colors cursor-pointer hover:bg-subtle flex gap-3 ${n.read ? '' : 'bg-brand-soft/60'}`}
                        >
                          <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${n.read ? 'bg-transparent' : 'bg-brand'}`} />
                          <span className="min-w-0">
                            <span className={`block text-sm ${n.read ? 'text-ink-soft' : 'text-ink font-semibold'}`}>{n.title}</span>
                            <span className="block text-sm text-muted mt-0.5 leading-snug">{n.message}</span>
                            <span className="block text-xs text-faint mt-1">{timeAgo(n.createdAt)}</span>
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Usuário */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setShowMenu(v => !v)}
                className="flex items-center gap-2.5 py-1.5 pl-1.5 pr-2 rounded-lg hover:bg-subtle transition-colors text-left cursor-pointer"
                aria-label="Menu do usuário"
                aria-expanded={showMenu}
              >
                <span className="w-8 h-8 rounded-full bg-accent text-white flex items-center justify-center font-semibold text-xs shrink-0">
                  {initials}
                </span>
                {/* admin tem 7 abas: o nome só aparece em telas bem largas (continua no menu) */}
                <span className={`${currentRole === 'admin' ? 'hidden xl:flex' : 'hidden md:flex'} flex-col leading-tight min-w-0 max-w-[260px] xl:max-w-[320px]`}>
                  <span className="text-sm font-semibold text-ink truncate">{currentUser.name}</span>
                  <span className="text-xs text-muted truncate" title={subtitle}>
                    {ROLE_LABEL[currentRole]} · {subtitle}
                  </span>
                </span>
                <ChevronDown className={`hidden sm:block w-4 h-4 text-muted transition-transform ${showMenu ? 'rotate-180' : ''}`} />
              </button>

              {showMenu && (
                <div className="absolute right-0 top-full mt-2 w-72 bg-surface rounded-xl shadow-xl border border-line py-1.5 z-50 anim-pop">
                  <div className="px-4 py-3 border-b border-line">
                    <p className="text-sm font-semibold text-ink truncate">{currentUser.name}</p>
                    <p className="text-xs text-muted mt-0.5 truncate" title={currentUser.email}>{currentUser.email}</p>
                    <p className="text-xs text-muted mt-1 truncate">{ROLE_LABEL[currentRole]} · {subtitle}</p>
                  </div>
                  <div className="p-1.5">
                    <MenuItem icon={<Settings className="w-4 h-4" />} onClick={() => { setShowMenu(false); setShowSettingsModal(true); }}>
                      Minha conta
                    </MenuItem>
                    <MenuItem icon={<HelpCircle className="w-4 h-4" />} onClick={() => { setShowMenu(false); setShowHelpModal(true); }}>
                      Central de ajuda
                    </MenuItem>
                    {currentRole !== 'admin' && (
                      <MenuItem
                        icon={currentRole === 'contractor' ? <Wrench className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                        onClick={() => { setShowMenu(false); switchDemoView(currentRole === 'contractor' ? 'provider' : 'contractor'); }}
                        hint="demo"
                      >
                        {currentRole === 'contractor' ? 'Ver como técnico' : 'Ver como síndico'}
                      </MenuItem>
                    )}
                    <MenuItem icon={<RotateCcw className="w-4 h-4" />} onClick={confirmReset} hint="Ctrl+Alt+R">
                      Resetar demo
                    </MenuItem>
                  </div>
                  <div className="border-t border-line p-1.5">
                    <MenuItem icon={<LogOut className="w-4 h-4" />} onClick={() => { setShowMenu(false); logout(); }} danger>
                      Sair
                    </MenuItem>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Navegação no celular/tablet */}
        <nav className="lg:hidden flex items-center gap-1 pb-2 -mx-1 overflow-x-auto scrollbar-none" aria-label="Principal">
          {navItems.map(item => {
            const active = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                disabled={isLocked(item.id)}
                title={isLocked(item.id) ? 'Disponível após aprovação' : undefined}
                className={`px-3 py-1.5 text-sm rounded-lg whitespace-nowrap transition-colors flex items-center gap-1 ${
                  isLocked(item.id) ? 'text-faint cursor-not-allowed' : active ? 'text-ink font-semibold bg-subtle cursor-pointer' : 'text-muted hover:bg-subtle cursor-pointer'
                }`}
              >
                {isLocked(item.id) && <Lock className="w-3 h-3" />}{item.label}{badgeFor(item.id)}
              </button>
            );
          })}
        </nav>
      </div>

      {showSettingsModal && <AccountSettingsModal onClose={() => setShowSettingsModal(false)} />}
      {showHelpModal && <HelpCenterModal onClose={() => setShowHelpModal(false)} />}
    </header>
  );
};

const MenuItem: React.FC<{
  icon: React.ReactNode;
  onClick: () => void;
  children: React.ReactNode;
  hint?: string;
  danger?: boolean;
}> = ({ icon, onClick, children, hint, danger }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full px-3 py-2 text-left text-sm rounded-lg flex items-center gap-2.5 transition-colors cursor-pointer ${
      danger ? 'text-rose-600 hover:bg-rose-50' : 'text-ink-soft hover:text-ink hover:bg-subtle'
    }`}
  >
    <span className={danger ? 'text-rose-500' : 'text-muted'}>{icon}</span>
    <span className="flex-1">{children}</span>
    {hint && <kbd className="text-[11px] text-faint font-sans">{hint}</kbd>}
  </button>
);

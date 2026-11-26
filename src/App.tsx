/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/common/Navbar';
import { Footer } from './components/common/Footer';
import { LoginView } from './components/auth/LoginView';
import { RegisterView } from './components/auth/RegisterView';
import { ContractorDashboard } from './components/contractor/ContractorDashboard';
import { ProviderDashboard } from './components/provider/ProviderDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ProjectSpecsModal } from './components/docs/ProjectSpecsModal';
import { NegotiationChatDrawer } from './components/chat/NegotiationChatDrawer';
import { HiringWizardModal } from './components/contractor/HiringWizardModal';
import { VirtualAssistantModal } from './components/chat/VirtualAssistantModal';
import { MessageSquare } from 'lucide-react';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import { Toaster, toast } from 'sonner';
import { UserRole, NotificationItem } from './types';
import { useSmoothScroll, scrollToTop } from './lib/smoothScroll';
import { WelcomeScreen } from './components/welcome/WelcomeScreen';
import { AppErrorBoundary } from './components/common/AppErrorBoundary';
import { DataStatusPill } from './components/common/DataStatusPill';

/** Novas notificações do usuário logado aparecem como toast (sonner) */
const useNotificationToasts = (userId: string | undefined, notifications: NotificationItem[]) => {
  const seen = useRef<Set<string> | null>(null);
  const owner = useRef<string | undefined>(undefined);
  useEffect(() => {
    // ao entrar/trocar de perfil, as notificações antigas não viram toast
    if (owner.current !== userId || !seen.current) {
      owner.current = userId;
      seen.current = new Set(notifications.map(n => n.id));
      return;
    }
    const fresh = notifications.filter(n => !seen.current!.has(n.id));
    fresh.forEach(n => seen.current!.add(n.id));
    fresh.slice(0, 3).reverse().forEach(n => {
      const opts = { description: n.message };
      if (n.type === 'warning') toast.warning(n.title, opts);
      else if (n.type === 'success' || n.type === 'payment') toast.success(n.title, opts);
      else toast.info(n.title, opts);
    });
  }, [userId, notifications]);
};

/** Aba inicial de cada perfil */
export const defaultTabFor = (role: UserRole): string =>
  role === 'admin' ? 'overview' : role === 'contractor' ? 'search' : 'requests';

const AppContent: React.FC = () => {
  const { 
    currentUser, 
    currentRole,
    isNegotiationOpen,
    negotiatingProvider,
    closeNegotiationChat,
    startNegotiatedBooking,
    pendingNegotiatedBooking,
    clearNegotiatedBooking,
    setTrackedJobId,
    trackedJobId,
    resetDemo,
    notifications,
  } = useApp();

  useSmoothScroll();
  useNotificationToasts(currentUser?.id, notifications);

  // Quando o perfil muda (login, "Ver como técnico/síndico"), vai para a aba certa
  const prevRole = useRef(currentRole);
  useEffect(() => {
    if (prevRole.current === currentRole) return;
    prevRole.current = currentRole;
    setCurrentTab(currentRole === 'contractor' && trackedJobId ? 'tracking' : defaultTabFor(currentRole));
    scrollToTop(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRole]);

  // Atalho discreto para a apresentação: Ctrl+Alt+R volta a demo ao estado inicial
  // (Ctrl+Shift+R é o recarregamento forçado do navegador e não pode ser usado com segurança)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.altKey && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        if (window.confirm('Resetar a demonstração? Todos os pedidos e mensagens voltam ao estado inicial.')) {
          resetDemo();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resetDemo]);
  
  // Navigation tabs:
  // For admin: 'overview' | 'escrow' | 'jobs' | 'providers' | 'condos'
  // For contractor: 'search' | 'tracking' | 'jobs'
  // For provider: 'requests' | 'services' | 'schedule' | 'financial'
  const [currentTab, setCurrentTab] = useState<string>(
    defaultTabFor(currentRole)
  );

  // Auth screen mode (when logged out)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  // Tela de boas-vindas: uma vez a cada login (não aparece ao recarregar a página)
  const [showWelcome, setShowWelcome] = useState(false);

  // Ao sair, volta sempre para a tela de login (mesmo se a pessoa entrou pelo cadastro)
  useEffect(() => {
    if (!currentUser) setAuthMode('login');
  }, [currentUser]);
  
  // Project specs modal (RF01-20 / RN01-16)
  const [showSpecsModal, setShowSpecsModal] = useState(false);

  // Managed Virtual Assistant Modal
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);

  // If user role switches, align the default tab
  const handleTabChange = (newTab: string) => {
    setCurrentTab(newTab);
    scrollToTop();
  };

  // Login/cadastro ↔ sistema: transição suave (a tela de acesso sai, o painel entra)
  return (
    <AnimatePresence mode="wait" initial={false}>
      {!currentUser ? (
        <motion.div
          key="auth"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.985, filter: 'blur(4px)' }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-dvh w-full bg-surface font-sans selection:bg-brand selection:text-white"
        >
          {authMode === 'login' ? (
            <LoginView
              onGoToRegister={() => setAuthMode('register')}
              onSuccess={(role) => { setCurrentTab(defaultTabFor(role || currentRole)); setShowWelcome(true); }}
            />
          ) : (
            <RegisterView
              onGoToLogin={() => setAuthMode('login')}
              // prestador recém-cadastrado vai direto para "Cadastro em análise" (sem boas-vindas)
              onSuccess={(role) => { setCurrentTab(defaultTabFor(role || currentRole)); setShowWelcome(role !== 'provider'); }}
            />
          )}
          {showSpecsModal && <ProjectSpecsModal onClose={() => setShowSpecsModal(false)} />}
        </motion.div>
      ) : showWelcome ? (
        <WelcomeScreen key="welcome" onDone={() => { setShowWelcome(false); scrollToTop(true); }} />
      ) : (
        <motion.div
          key="app"
          // só opacidade: transform aqui quebraria os elementos "fixed" (modais, botão de ajuda)
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        >
          {renderApp()}
        </motion.div>
      )}
    </AnimatePresence>
  );

  function renderApp() {
  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink font-sans selection:bg-brand selection:text-white">
      {/* Top Corporate Navbar */}
      <Navbar
        currentTab={currentTab}
        onTabChange={handleTabChange}
        onOpenSpecsModal={() => setShowSpecsModal(true)}
        onOpenAuth={() => setAuthMode('login')}
        onOpenVirtualAssistant={() => setIsAssistantOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1 w-full mx-auto">
        {currentRole === 'admin' ? (
          <AdminDashboard
            currentTab={currentTab}
            onTabChange={handleTabChange}
          />
        ) : currentRole === 'contractor' ? (
          <ContractorDashboard
            currentTab={currentTab}
            onTabChange={handleTabChange}
          />
        ) : (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            <ProviderDashboard
              currentTab={currentTab}
              onTabChange={handleTabChange}
            />
          </div>
        )}
      </main>

      {/* System Footer */}
      <Footer onOpenSpecsModal={() => setShowSpecsModal(true)} />

      {/* Assistente: abre chamados em nome do condomínio, então só aparece para o síndico */}
      {currentRole === 'contractor' && (
        <div className="fixed bottom-5 right-5 z-40">
          <button
            onClick={() => setIsAssistantOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-surface hover:bg-hover text-ink rounded-full shadow-md hover:shadow-lg hover:-translate-y-0.5 border border-line transition-all duration-200 cursor-pointer active:scale-95"
          >
            <MessageSquare className="w-4 h-4 text-brand-ink" />
            <span className="text-sm font-semibold">Precisa de ajuda?</span>
          </button>
        </div>
      )}

      {/* Modal Interativo do Assistente Virtual Inteligente (Serviço Gerenciado) */}
      <VirtualAssistantModal
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        onTicketCreated={() => {
          setIsAssistantOpen(false);
          setTrackedJobId(null);
          setCurrentTab(currentRole === 'contractor' ? 'tracking' : defaultTabFor(currentRole));
        }}
      />

      {/* Requisitos & Regras de Negócio Modal */}
      {showSpecsModal && (
        <ProjectSpecsModal onClose={() => setShowSpecsModal(false)} />
      )}

      {/* Interactive Negotiation Chat Drawer (RF10/RF11) */}
      <NegotiationChatDrawer
        isOpen={isNegotiationOpen}
        provider={negotiatingProvider}
        onClose={closeNegotiationChat}
        onAcceptProposal={(provider, agreedPrice, description) => {
          startNegotiatedBooking(provider, agreedPrice, description);
        }}
      />

      {/* Direct Flow to Escrow/Booking with Negotiated Values */}
      {pendingNegotiatedBooking && (
        <HiringWizardModal
          provider={pendingNegotiatedBooking.provider}
          initialPrice={pendingNegotiatedBooking.agreedPrice}
          initialDescription={pendingNegotiatedBooking.description}
          onClose={() => clearNegotiatedBooking()}
          onSuccess={(jobId) => {
            clearNegotiatedBooking();
            setTrackedJobId(jobId);
            setCurrentTab('tracking');
          }}
        />
      )}
    </div>
  );
  }
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppErrorBoundary>
        <AppProvider>
          <AppContent />
          <DataStatusPill />
        </AppProvider>
      </AppErrorBoundary>
      {/* Notificações do sistema inteiro: canto inferior direito, acima do botão "Precisa de ajuda?",
          longe do header */}
      <Toaster
        position="bottom-right"
        richColors
        closeButton
        duration={2500}
        visibleToasts={3}
        offset={{ bottom: 80, right: 20 }}
        mobileOffset={{ bottom: 80, right: 12, left: 12 }}
        toastOptions={{ style: { fontFamily: 'var(--font-sans)' } }}
      />
    </MotionConfig>
  );
}

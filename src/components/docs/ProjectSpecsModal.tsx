import React, { useState } from 'react';
import { Portal } from '../common/Portal';
import { X, CheckCircle2, ShieldCheck, BookOpen, Layers, GitBranch, FileText } from 'lucide-react';

interface ProjectSpecsModalProps {
  onClose: () => void;
}

const ProjectSpecsModalInner: React.FC<ProjectSpecsModalProps> = ({ onClose }) => {
  const [activeDocTab, setActiveDocTab] = useState<'rf' | 'rn' | 'uc' | 'about'>('rn');

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-gray-900/40 backdrop-blur-sm anim-fade flex items-center justify-center p-4">
      <div className="bg-surface w-full max-w-3xl rounded-2xl shadow-xl border border-line overflow-hidden anim-pop max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="p-5 bg-surface border-b border-line flex items-center justify-between flex-shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs bg-subtle border border-line font-medium px-2 py-0.5 rounded-md text-ink-soft">
                Fábrica de Projetos VI · LEAVENING
              </span>
              <span className="text-faint">·</span>
              <span className="text-xs text-muted font-mono">Orientador: Prof. Cristóvam</span>
            </div>
            <h2 className="text-base font-bold text-ink mt-0.5">
              Especificação de Requisitos & Regras de Negócio - Indispense Fix
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-hover cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-1 p-2 bg-subtle border-b border-line text-xs font-semibold flex-shrink-0">
          <button
            onClick={() => setActiveDocTab('rn')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeDocTab === 'rn' ? 'bg-white text-ink shadow-2xs font-bold' : 'text-ink-soft hover:text-ink'
            }`}
          >
            Regras de Negócio (RN01 - RN16)
          </button>
          <button
            onClick={() => setActiveDocTab('rf')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeDocTab === 'rf' ? 'bg-white text-ink shadow-2xs font-bold' : 'text-ink-soft hover:text-ink'
            }`}
          >
            Requisitos Funcionais (RF01 - RF20)
          </button>
          <button
            onClick={() => setActiveDocTab('uc')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeDocTab === 'uc' ? 'bg-white text-ink shadow-2xs font-bold' : 'text-ink-soft hover:text-ink'
            }`}
          >
            Casos de Uso (UC01 - UC14)
          </button>
          <button
            onClick={() => setActiveDocTab('about')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeDocTab === 'about' ? 'bg-white text-ink shadow-2xs font-bold' : 'text-ink-soft hover:text-ink'
            }`}
          >
            Sobre a Equipe & Solução
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-4 text-sm">
          {activeDocTab === 'rn' && (
            <div className="space-y-3">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900">
                <span className="font-bold block">Regra Central Implementada (RN08 / RN09):</span>
                "O pagamento fica retido pela plataforma até a conclusão do serviço. O pagamento somente será liberado ao prestador após a confirmação da conclusão do serviço e avaliação do contratante."
              </div>

              <div className="space-y-2">
                {[
                  { code: 'RN01', desc: 'Todo usuário deverá possuir cadastro para utilizar os serviços da plataforma.' },
                  { code: 'RN02', desc: 'O usuário deverá informar se utilizará a plataforma como contratante ou prestador.' },
                  { code: 'RN03', desc: 'Um prestador deverá cadastrar pelo menos um serviço para aparecer nas buscas relacionadas àquela categoria.' },
                  { code: 'RN04', desc: 'O prestador deverá informar sua disponibilidade para permitir o agendamento dos serviços.' },
                  { code: 'RN05', desc: 'O contratante poderá visualizar prestadores de acordo com as categorias de serviços disponíveis.' },
                  { code: 'RN06', desc: 'A contratação somente será efetivada após a definição das condições do serviço entre contratante e prestador.' },
                  { code: 'RN07', desc: 'O agendamento deverá ocorrer de acordo com a disponibilidade informada pelo prestador.' },
                  { code: 'RN08', desc: 'O pagamento ficará retido pela plataforma até a conclusão do serviço, conforme as condições estabelecidas na contratação.' },
                  { code: 'RN09', desc: 'O pagamento será liberado ao prestador após a confirmação da conclusão do serviço e avaliação do contratante.' },
                  { code: 'RN10', desc: 'O contratante poderá avaliar o prestador após a realização do serviço.' },
                  { code: 'RN11', desc: 'O prestador poderá avaliar o contratante após a conclusão do serviço.' },
                  { code: 'RN12', desc: 'As avaliações deverão estar vinculadas a serviços efetivamente realizados pela plataforma.' },
                  { code: 'RN13', desc: 'O histórico de serviços deverá registrar as contratações realizadas pelo usuário.' },
                  { code: 'RN14', desc: 'Um serviço não poderá ser agendado para um horário que já esteja ocupado pelo prestador.' },
                  { code: 'RN15', desc: 'O prestador deverá manter suas informações e disponibilidade atualizadas para receber novas solicitações.' },
                  { code: 'RN16', desc: 'Futuro: A plataforma poderá oferecer antecipação de recebíveis por meio de parceiros financeiros, permitindo que o prestador receba antecipadamente valores de serviços contratados com prazo de pagamento corporativo.' },
                ].map((item) => (
                  <div key={item.code} className="p-3 bg-subtle border border-line rounded-xl flex items-start gap-3">
                    <span className="font-mono font-bold text-accent bg-surface border border-line px-1.5 py-0.5 rounded text-[11px]">
                      {item.code}
                    </span>
                    <p className="text-ink-soft leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeDocTab === 'rf' && (
            <div className="space-y-2">
              {[
                { code: 'RF01', desc: 'Cadastro de usuários como contratante ou prestador de serviços.' },
                { code: 'RF02', desc: 'Contratante realiza login e acessa sua conta.' },
                { code: 'RF03', desc: 'Prestador realiza login e acessa sua conta.' },
                { code: 'RF04', desc: 'Prestador cadastra os serviços de manutenção que oferece.' },
                { code: 'RF05', desc: 'Prestador informa valores e disponibilidade para os serviços cadastrados.' },
                { code: 'RF06', desc: 'Disponibilização de categorias de serviços de manutenção condominial.' },
                { code: 'RF07', desc: 'Contratante pesquisa prestadores por categoria de serviço.' },
                { code: 'RF08', desc: 'Apresentação de informações dos prestadores, serviços, valores, disponibilidade e avaliações.' },
                { code: 'RF09', desc: 'Contratante solicita a contratação de um serviço.' },
                { code: 'RF10', desc: 'Comunicação entre contratante e prestador por meio de chat.' },
                { code: 'RF11', desc: 'Negociação de condições do serviço entre contratante e prestador.' },
                { code: 'RF12', desc: 'Agendamento do serviço.' },
                { code: 'RF13', desc: 'Pagamento do serviço contratado.' },
                { code: 'RF14', desc: 'Acompanhamento do status da contratação.' },
                { code: 'RF15', desc: 'Contratante avalia o prestador após a conclusão do serviço.' },
                { code: 'RF16', desc: 'Prestador avalia o contratante após a conclusão do serviço.' },
                { code: 'RF17', desc: 'Registro do histórico de serviços realizados.' },
                { code: 'RF18', desc: 'Prestador acompanha suas solicitações e serviços agendados.' },
                { code: 'RF19', desc: 'Prestador acompanha seus pagamentos.' },
                { code: 'RF20', desc: 'Envio de notificações relacionadas às solicitações, agendamentos e status.' },
              ].map((item) => (
                <div key={item.code} className="p-2.5 bg-subtle border border-line rounded-lg flex items-center gap-3">
                  <span className="font-mono font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded text-[10px]">
                    {item.code}
                  </span>
                  <p className="text-ink-soft">{item.desc}</p>
                </div>
              ))}
            </div>
          )}

          {activeDocTab === 'uc' && (
            <div className="space-y-2">
              {[
                { code: 'UC01', name: 'Realizar cadastro', actor: 'Contratante / Prestador' },
                { code: 'UC02', name: 'Realizar login', actor: 'Contratante / Prestador' },
                { code: 'UC03', name: 'Pesquisar prestadores', actor: 'Contratante' },
                { code: 'UC04', name: 'Visualizar prestador', actor: 'Contratante' },
                { code: 'UC05', name: 'Solicitar serviço', actor: 'Contratante' },
                { code: 'UC06', name: 'Negociar serviço', actor: 'Contratante / Prestador' },
                { code: 'UC07', name: 'Agendar serviço', actor: 'Contratante / Prestador' },
                { code: 'UC08', name: 'Realizar pagamento (Escrow)', actor: 'Contratante' },
                { code: 'UC09', name: 'Gerenciar serviço', actor: 'Contratante / Prestador' },
                { code: 'UC10', name: 'Avaliar usuário', actor: 'Contratante / Prestador' },
                { code: 'UC11', name: 'Gerenciar serviços oferecidos', actor: 'Prestador' },
                { code: 'UC12', name: 'Gerenciar disponibilidade', actor: 'Prestador' },
                { code: 'UC13', name: 'Consultar histórico', actor: 'Contratante / Prestador' },
                { code: 'UC14', name: 'Consultar pagamentos', actor: 'Prestador' },
              ].map((uc) => (
                <div key={uc.code} className="p-2.5 bg-subtle border border-line rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-ink-soft bg-surface border border-line px-1.5 py-0.5 rounded text-[10px]">
                      {uc.code}
                    </span>
                    <span className="font-semibold text-ink">{uc.name}</span>
                  </div>
                  <span className="text-[10px] text-muted font-mono">{uc.actor}</span>
                </div>
              ))}
            </div>
          )}

          {activeDocTab === 'about' && (
            <div className="space-y-4">
              <div className="p-4 bg-subtle rounded-xl border border-line">
                <h4 className="font-bold text-ink mb-2">Projeto Acadêmico & Startup Leavening</h4>
                <p className="text-ink-soft leading-relaxed">
                  O <strong>Indispense Fix</strong> foi concebido para resolver o gargalo da contratação de serviços de manutenção predial em condomínios. Ele conecta síndicos e administradoras a engenheiros e técnicos habilitados com segurança financeira garantida por custódia (Escrow).
                </p>
                <div className="mt-4 pt-3 border-t border-line">
                  <span className="font-semibold text-ink-soft block mb-1">Integrantes da Equipe:</span>
                  <ul className="grid grid-cols-2 gap-1 text-ink-soft font-medium">
                    <li>• Alani da Silva Rodrigues</li>
                    <li>• Ana Karla de Souza Moretão</li>
                    <li>• Giovanna Gonçalves Batista</li>
                    <li>• Lucas Nunes Alves da Silva</li>
                    <li>• Marcelo Henrique Amorim</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-surface border-t border-line flex justify-end flex-shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-semibold cursor-pointer"
          >
            Entendido / Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

/** Sempre renderizado no <body> (ver Portal) */
export const ProjectSpecsModal: React.FC<ProjectSpecsModalProps> = (props) => <Portal><ProjectSpecsModalInner {...props} /></Portal>;

import React, { useState } from 'react';
import {
  PhoneCall,
  CreditCard,
  Clock,
  Wifi,
  SignalLow,
  WifiOff,
  RotateCcw,
  Sparkles,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { ConnectionMode, KaiuState, ScreenRoute } from '../types/kaiu';
import { KaiuLogo } from '../components/KaiuLogo';
import { formatKz, formatUsd } from '../utils/format';

interface ProfileScreenProps {
  state: KaiuState;
  onNavigate: (route: ScreenRoute) => void;
  onSetMode: (mode: ConnectionMode) => void;
  onOpenUssd: () => void;
  onReplayOnboarding: () => void;
  onResetDemo: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  state,
  onNavigate,
  onSetMode,
  onOpenUssd,
  onReplayOnboarding,
  onResetDemo,
}) => {
  const [resetNotice, setResetNotice] = useState(false);

  const handleReset = () => {
    onResetDemo();
    setResetNotice(true);
    window.setTimeout(() => setResetNotice(false), 2600);
  };

  return (
    <div className="px-4 pt-4 pb-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display font-extrabold text-2xl text-[#131711]">
          Perfil e definições
        </h1>
        <KaiuLogo variant="wordmark" size={28} />
      </div>

      {/* User Identity Card */}
      <section className="rounded-[26px] bg-[#0B6B3A] text-[#F7F5EF] p-5 flex items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-[#FFC531] text-[#131711] font-display font-extrabold text-2xl flex items-center justify-center shrink-0">
          {state.user.name
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((p) => p[0])
            .join('')
            .toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display font-extrabold text-lg text-[#F7F5EF] truncate">
            {state.user.name}
          </p>
          <p className="text-sm text-[#FFC531] font-bold tabular-nums">
            {state.user.phone}
          </p>
          <p className="inline-flex items-center gap-1 text-xs text-[#F7F5EF]/80 mt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#FFC531]" />
            Conta KAIU activa • Sem banco
          </p>
        </div>
      </section>

      {/* Featured USSD Offline Simulator Trigger */}
      <section className="rounded-[26px] bg-[#131711] text-[#F7F5EF] p-5 space-y-3 border-2 border-[#FFC531]">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FFC531] text-[#131711] flex items-center justify-center shrink-0">
            <PhoneCall className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFC531]">
              Modo USSD (*404#)
            </span>
            <h2 className="font-display font-extrabold text-lg text-[#F7F5EF] leading-snug">
              Funciona até num telemóvel simples sem internet
            </h2>
            <p className="text-xs text-[#F7F5EF]/75 mt-1 leading-relaxed">
              Experimenta o menu de texto *404# para ver saldo, enviar dinheiro, pagar na praça ou contribuir na kixikila — e o teu saldo real muda na hora.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenUssd}
          className="w-full min-h-[58px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
        >
          <PhoneCall className="w-5 h-5" />
          <span>Simular telemóvel sem internet</span>
        </button>
      </section>

      {/* Quick Connection Mode Switcher */}
      <section className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-3">
        <h2 className="font-display font-extrabold text-sm text-[#131711]">
          Modo de rede da app
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'online', label: 'Online', Icon: Wifi },
              { id: 'no_data', label: 'Sem dados', Icon: SignalLow },
              { id: 'offline', label: 'Offline', Icon: WifiOff },
            ] as Array<{ id: ConnectionMode; label: string; Icon: React.ComponentType<{ className?: string }> }>
          ).map(({ id, label, Icon }) => {
            const active = state.connectionMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSetMode(id)}
                className={`min-h-[56px] rounded-2xl border-2 flex flex-col items-center justify-center gap-1 cursor-pointer ${
                  active
                    ? 'border-[#0B6B3A] bg-[#E6F2EB] text-[#0B6B3A]'
                    : 'border-[#E5DFD2] bg-[#F7F5EF] text-[#5A6056]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-xs font-bold">{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Shortcuts to Virtual Card & History */}
      <section className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] divide-y divide-[#F0ECE2] overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate('card')}
          className="w-full min-h-[68px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[#F7F5EF] cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#E6F2EB] text-[#0B6B3A] flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-extrabold text-sm text-[#131711]">
                Cartão Virtual (USD)
              </p>
              <p className="text-xs text-[#5A6056]">
                Saldo {formatUsd(state.virtualCard.balanceUsd)} • Shein, Netflix, anúncios
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-[#5A6056] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('history')}
          className="w-full min-h-[68px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[#F7F5EF] cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#E6F2EB] text-[#0B6B3A] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-extrabold text-sm text-[#131711]">
                Histórico completo
              </p>
              <p className="text-xs text-[#5A6056]">
                {state.transactions.length} movimentos • Saldo {formatKz(state.user.balanceKz)}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-[#5A6056] shrink-0" />
        </button>
      </section>

      {/* Demo Controls */}
      <section className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-2.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[#5A6056]">
          Opções do protótipo
        </p>

        <button
          type="button"
          onClick={onReplayOnboarding}
          className="w-full min-h-[52px] rounded-xl bg-[#F7F5EF] border border-[#E5DFD2] px-4 flex items-center justify-between text-sm font-bold text-[#131711] cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0B6B3A]" />
            Rever apresentação e registo
          </span>
          <ChevronRight className="w-4 h-4 text-[#5A6056]" />
        </button>

        <button
          type="button"
          onClick={handleReset}
          className="w-full min-h-[52px] rounded-xl bg-[#FDECE9] border border-[#C83E2B]/20 px-4 flex items-center justify-between text-sm font-bold text-[#C83E2B] cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <RotateCcw className="w-4 h-4" />
            Repor saldos de exemplo (84.500 Kz)
          </span>
          <ChevronRight className="w-4 h-4" />
        </button>

        {resetNotice ? (
          <p className="text-xs font-bold text-[#0B6B3A] text-center pt-1">
            Dados de demonstração repostos com sucesso!
          </p>
        ) : null}

        <p className="text-[11px] text-center text-[#5A6056] pt-1">
          PIN actual: <strong className="text-[#131711]">{state.user.pin}</strong> • Slogan: <strong>Mandou, KAIU.</strong>
        </p>
      </section>
    </div>
  );
};

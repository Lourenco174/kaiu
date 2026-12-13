import React, { useState } from 'react';
import {
  PhoneCall,
  CreditCard,
  Clock,
  Wifi,
  SignalLow,
  WifiOff,
  LogOut,
  Lock,
  KeyRound,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  Gauge,
  X,
} from 'lucide-react';
import { ActionResult, ConnectionMode, KaiuState, ScreenRoute } from '../types/kaiu';
import { KaiuLogo } from '../components/KaiuLogo';
import { formatKz, formatUsd } from '../utils/format';

interface ProfileScreenProps {
  state: KaiuState;
  onNavigate: (route: ScreenRoute) => void;
  onSetMode: (mode: ConnectionMode) => void;
  onOpenUssd: () => void;
  onChangePin: (currentPin: string, newPin: string) => Promise<ActionResult>;
  onLockApp: () => void;
  onSwitchAccount: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  state,
  onNavigate,
  onSetMode,
  onOpenUssd,
  onChangePin,
  onLockApp,
  onSwitchAccount,
}) => {
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinMessage, setPinMessage] = useState('');
  const [pinSuccess, setPinSuccess] = useState(false);

  const handlePinUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(currentPin) || !/^\d{4}$/.test(newPin)) {
      setPinMessage('Escreve 4 números para o PIN actual e 4 números para o novo PIN.');
      return;
    }
    setPinBusy(true);
    setPinMessage('');
    try {
      const res = await onChangePin(currentPin, newPin);
      if (!res.ok) {
        setPinMessage(res.message || 'Não foi possível alterar o PIN.');
        return;
      }
      setPinSuccess(true);
      setCurrentPin('');
      setNewPin('');
      window.setTimeout(() => {
        setPinModalOpen(false);
        setPinSuccess(false);
      }, 1200);
    } finally {
      setPinBusy(false);
    }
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
            .toUpperCase() || 'KU'}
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

      {/* Security SMS lockout alert banner if present */}
      {state.user.lastSecurityAlert ? (
        <section className="rounded-2xl bg-[#FFF5D6] border border-[#FFC531] p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#805B00] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#131711]">Aviso de segurança</p>
            <p className="text-xs text-[#5A6056] mt-0.5 leading-relaxed">
              {state.user.lastSecurityAlert}
            </p>
          </div>
        </section>
      ) : null}

      {/* KYC Tier Limits & Transparent Fee Table */}
      <section className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-display font-extrabold text-sm text-[#131711]">
            <Gauge className="w-4 h-4 text-[#0B6B3A]" />
            <span>Limites e taxas</span>
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-[#E6F2EB] text-[#0B6B3A] text-[11px] font-bold">
            {state.user.kycTierLabel || 'Escalão 1 — Só telemóvel'}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#5A6056]">Movimentado hoje</span>
            <span className="font-bold text-[#131711] tabular-nums">
              {formatKz(state.user.dailyOutflowKz || 0)} /{' '}
              {formatKz(state.user.dailyLimitKz || 50000)}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#EAE5D9] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0B6B3A]"
              style={{
                width: `${Math.min(
                  100,
                  Math.round(
                    ((state.user.dailyOutflowKz || 0) /
                      Math.max(1, state.user.dailyLimitKz || 50000)) *
                      100
                  )
                )}%`,
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
          <div className="rounded-xl bg-[#F7F5EF] p-2.5">
            <p className="text-[#5A6056]">Por operação</p>
            <p className="font-display font-extrabold text-xs text-[#131711] tabular-nums mt-0.5">
              {formatKz(state.user.singleTxLimitKz || 30000)}
            </p>
          </div>
          <div className="rounded-xl bg-[#F7F5EF] p-2.5">
            <p className="text-[#5A6056]">Saldo máximo</p>
            <p className="font-display font-extrabold text-xs text-[#131711] tabular-nums mt-0.5">
              {formatKz(state.user.maxBalanceKz || 250000)}
            </p>
          </div>
        </div>

        <div className="border-t border-[#F0ECE2] pt-2.5 space-y-1 text-[11px] text-[#5A6056]">
          <div className="flex items-center justify-between">
            <span>Envios KAIU (mín. 10 Kz)</span>
            <span className="font-bold text-[#0B6B3A]">0 Kz (Promo • normal 0,5%)</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Pagar comerciante QR</span>
            <span className="font-bold text-[#0B6B3A]">0 Kz (Promo • normal 1,0%)</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Levantamento em agente</span>
            <span className="font-bold text-[#0B6B3A]">0 Kz (Promo • normal 1,5%)</span>
          </div>
        </div>
      </section>

      {/* USSD Offline Access */}
      <section className="rounded-[26px] bg-[#131711] text-[#F7F5EF] p-5 space-y-3 border-2 border-[#FFC531]">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FFC531] text-[#131711] flex items-center justify-center shrink-0">
            <PhoneCall className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFC531]">
              Menu USSD (*404#)
            </span>
            <h2 className="font-display font-extrabold text-lg text-[#F7F5EF] leading-snug">
              Usa a KAIU sem internet pelo menu *404#
            </h2>
            <p className="text-xs text-[#F7F5EF]/75 mt-1 leading-relaxed">
              Consulta saldo, envia Kwanzas para outros telemóveis, paga na praça ou na kixikila usando o menu leve de texto.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenUssd}
          className="w-full min-h-[58px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
        >
          <PhoneCall className="w-5 h-5" />
          <span>Abrir menu USSD *404#</span>
        </button>
      </section>

      {/* Network Mode */}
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
            ] as Array<{
              id: ConnectionMode;
              label: string;
              Icon: React.ComponentType<{ className?: string }>;
            }>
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

      {/* Shortcuts */}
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
          onClick={() => onNavigate('verify')}
          className="w-full min-h-[68px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[#F7F5EF] cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#E6F2EB] text-[#0B6B3A] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-extrabold text-sm text-[#131711]">
                Verificar comprovativo anti-burla
              </p>
              <p className="text-xs text-[#5A6056]">
                Confirmar código KAIU-XXXX-XXXX na hora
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

      {/* Account security & session */}
      <section className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-2.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[#5A6056]">
          Segurança e conta
        </p>

        <button
          type="button"
          onClick={() => {
            setPinMessage('');
            setPinSuccess(false);
            setPinModalOpen(true);
          }}
          className="w-full min-h-[54px] rounded-xl bg-[#F7F5EF] border border-[#E5DFD2] px-4 flex items-center justify-between text-sm font-bold text-[#131711] cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0B6B3A]" />
            Alterar PIN de 4 números
          </span>
          <ChevronRight className="w-4 h-4 text-[#5A6056]" />
        </button>

        <button
          type="button"
          onClick={onLockApp}
          className="w-full min-h-[54px] rounded-xl bg-[#E6F2EB] border border-[#0B6B3A]/20 px-4 flex items-center justify-between text-sm font-bold text-[#0B6B3A] cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Lock className="w-4 h-4" />
            Sair (bloquear com PIN)
          </span>
          <ChevronRight className="w-4 h-4 text-[#0B6B3A]" />
        </button>

        <button
          type="button"
          onClick={onSwitchAccount}
          className="w-full min-h-[54px] rounded-xl bg-[#FDECE9] border border-[#C83E2B]/20 px-4 flex items-center justify-between text-sm font-bold text-[#C83E2B] cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <LogOut className="w-4 h-4" />
            Trocar de conta (outro número)
          </span>
          <ChevronRight className="w-4 h-4 text-[#C83E2B]" />
        </button>
      </section>

      {/* Change PIN modal */}
      {pinModalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-[#131711]/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Alterar PIN"
        >
          <form
            onSubmit={(e) => void handlePinUpdate(e)}
            className="w-full max-w-[420px] bg-[#F7F5EF] rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 animate-sheet-up space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-lg text-[#131711]">
                Alterar PIN
              </h3>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                aria-label="Fechar"
                className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="pin-old" className="block text-xs font-bold text-[#131711] mb-1.5">
                PIN actual (4 números)
              </label>
              <input
                id="pin-old"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full min-h-[54px] rounded-2xl bg-[#FFFFFF] border border-[#D4CEBE] px-4 text-xl font-bold tracking-widest text-[#131711] outline-none focus:border-[#0B6B3A]"
              />
            </div>

            <div>
              <label htmlFor="pin-new" className="block text-xs font-bold text-[#131711] mb-1.5">
                Novo PIN (4 números)
              </label>
              <input
                id="pin-new"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full min-h-[54px] rounded-2xl bg-[#FFFFFF] border border-[#D4CEBE] px-4 text-xl font-bold tracking-widest text-[#131711] outline-none focus:border-[#0B6B3A]"
              />
            </div>

            {pinMessage ? (
              <p className="text-xs font-semibold text-[#C83E2B]">{pinMessage}</p>
            ) : null}

            {pinSuccess ? (
              <p className="text-xs font-bold text-[#0B6B3A]">PIN actualizado com sucesso!</p>
            ) : null}

            <button
              type="submit"
              disabled={pinBusy}
              className="w-full min-h-[56px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base cursor-pointer disabled:opacity-60"
            >
              {pinBusy ? 'A guardar...' : 'Guardar novo PIN'}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
};

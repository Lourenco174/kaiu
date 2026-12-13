import React, { useState } from 'react';
import {
  Send,
  QrCode,
  ScanLine,
  Store,
  Eye,
  EyeOff,
  Wifi,
  WifiOff,
  SignalLow,
  CreditCard,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  Wallet,
  X,
  RefreshCw,
} from 'lucide-react';
import { KaiuLogo } from '../components/KaiuLogo';
import { ActionResult, ConnectionMode, KaiuState, ScreenRoute } from '../types/kaiu';
import { formatKz, formatTimeLabel, formatUsd } from '../utils/format';

interface HomeScreenProps {
  state: KaiuState;
  syncing: boolean;
  onSyncNow: () => void;
  onNavigate: (route: ScreenRoute) => void;
  onSetMode: (mode: ConnectionMode) => void;
  onToggleHide: () => void;
  onMoveOfflinePocket: (
    direction: 'to_offline' | 'to_main',
    amountKz: number
  ) => Promise<ActionResult>;
  onOpenUssd: () => void;
}

const MODE_META: Record<
  ConnectionMode,
  {
    label: string;
    desc: string;
    pillClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  online: {
    label: 'Online',
    desc: 'Ligado à rede. Saldo e envios sincronizam em tempo real entre telemóveis.',
    pillClass: 'bg-[#E6F2EB] text-[#0B6B3A] border-[#0B6B3A]/20',
    Icon: Wifi,
  },
  no_data: {
    label: 'Sem dados',
    desc: 'Sem saldo de internet. Usa o canal leve ou o menu USSD *404#.',
    pillClass: 'bg-[#FFF5D6] text-[#805B00] border-[#FFC531]',
    Icon: SignalLow,
  },
  offline: {
    label: 'Offline',
    desc: 'Sem rede nenhuma. Os pagamentos saem do Bolso Offline e sincronizam quando a rede voltar.',
    pillClass: 'bg-[#131711] text-[#FFC531] border-[#131711]',
    Icon: WifiOff,
  },
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  state,
  syncing,
  onSyncNow,
  onNavigate,
  onSetMode,
  onToggleHide,
  onMoveOfflinePocket,
  onOpenUssd,
}) => {
  const [modeSheetOpen, setModeSheetOpen] = useState(false);
  const [pocketSheetOpen, setPocketSheetOpen] = useState(false);
  const [pocketDirection, setPocketDirection] = useState<'to_offline' | 'to_main'>('to_offline');
  const [pocketAmount, setPocketAmount] = useState(5000);
  const [pocketBusy, setPocketBusy] = useState(false);
  const [pocketFeedback, setPocketFeedback] = useState('');

  const modeInfo = MODE_META[state.connectionMode];
  const ModeIcon = modeInfo.Icon;
  const firstName = state.user.name.split(' ')[0] || 'Cliente';
  const recentTxs = state.transactions.slice(0, 4);

  const handlePocketSubmit = async () => {
    setPocketBusy(true);
    setPocketFeedback('');
    try {
      const res = await onMoveOfflinePocket(pocketDirection, pocketAmount);
      if (!res.ok) {
        setPocketFeedback(res.message || 'Não foi possível mover este valor.');
        return;
      }
      setPocketSheetOpen(false);
    } finally {
      setPocketBusy(false);
    }
  };

  return (
    <div className="px-4 pt-4 pb-6 space-y-4">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <KaiuLogo variant="icon" size={38} />
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#5A6056] leading-tight">Olá,</p>
            <p className="font-display font-extrabold text-base text-[#131711] truncate leading-tight">
              {firstName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onSyncNow}
            aria-label="Actualizar saldo"
            className="w-9 h-9 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center text-[#0B6B3A] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setModeSheetOpen(true)}
            aria-label="Mudar modo de ligação"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-bold cursor-pointer transition-colors ${modeInfo.pillClass}`}
          >
            <ModeIcon className="w-4 h-4" />
            <span>{modeInfo.label}</span>
          </button>
        </div>
      </header>

      {/* Pending offline sync banner */}
      {state.pendingOfflineOps.length > 0 ? (
        <div className="rounded-2xl bg-[#FFF5D6] border border-[#FFC531] px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-xs font-bold text-[#131711]">
            {state.pendingOfflineOps.length} operação(ões) Offline à espera de rede para sincronizar.
          </p>
          {state.connectionMode !== 'offline' ? (
            <button
              type="button"
              onClick={onSyncNow}
              className="px-3 py-1.5 rounded-xl bg-[#0B6B3A] text-[#F7F5EF] text-xs font-bold shrink-0 cursor-pointer"
            >
              Sincronizar
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Offline / Sem Dados banner */}
      {state.connectionMode !== 'online' ? (
        <div className="rounded-2xl bg-[#FFF5D6] border border-[#FFC531] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#131711]">
              {state.connectionMode === 'offline'
                ? 'Estás em Modo Offline'
                : 'A funcionar sem saldo de dados'}
            </p>
            <p className="text-xs text-[#5A6056] mt-0.5">
              {state.connectionMode === 'offline'
                ? 'Pagamentos saem do Bolso Offline e sincronizam depois.'
                : 'Também podes usar o menu rápido *404#.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenUssd}
            className="px-3 py-2 rounded-xl bg-[#131711] text-[#FFC531] text-xs font-bold shrink-0 cursor-pointer"
          >
            Abrir *404#
          </button>
        </div>
      ) : null}

      {/* Main Balance Card */}
      <section className="rounded-[26px] bg-[#0B6B3A] text-[#F7F5EF] p-5 shadow-md">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-[#F7F5EF]/85">Saldo principal</span>
          <button
            type="button"
            onClick={onToggleHide}
            aria-label={state.hideBalances ? 'Mostrar saldo' : 'Esconder saldo'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#08502B] text-xs font-semibold text-[#F7F5EF] cursor-pointer"
          >
            {state.hideBalances ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{state.hideBalances ? 'Mostrar' : 'Esconder'}</span>
          </button>
        </div>

        <p className="font-display font-extrabold text-[38px] leading-tight tracking-tight text-[#F7F5EF] tabular-nums mt-2">
          {state.hideBalances ? '•••••• Kz' : formatKz(state.user.balanceKz)}
        </p>

        <div className="mt-3 flex items-center justify-between text-xs text-[#F7F5EF]/80">
          <span className="tabular-nums">{state.user.phone}</span>
          <span className="font-semibold text-[#FFC531]">Mandou, KAIU.</span>
        </div>

        {/* Bolso Offline strip */}
        <div className="mt-4 rounded-2xl bg-[#08502B] border border-[#F7F5EF]/15 p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#FFC531] text-[#131711] flex items-center justify-center shrink-0">
              <Wallet className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#FFC531] flex items-center gap-1">
                <WifiOff className="w-3.5 h-3.5" />
                <span>Bolso Offline</span>
              </p>
              <p className="font-display font-extrabold text-xl text-[#F7F5EF] tabular-nums leading-tight mt-0.5">
                {state.hideBalances ? '•••• Kz' : formatKz(state.user.offlineBalanceKz)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPocketFeedback('');
              setPocketSheetOpen(true);
            }}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#F7F5EF] text-[#0B6B3A] font-bold text-xs shrink-0 cursor-pointer active:scale-95 transition-transform"
          >
            Gerir
          </button>
        </div>
      </section>

      {/* Helpful deposit CTA when new account has 0 Kz */}
      {state.user.balanceKz === 0 && state.user.offlineBalanceKz === 0 ? (
        <button
          type="button"
          onClick={() => onNavigate('agents')}
          className="w-full rounded-2xl bg-[#FFF5D6] border-2 border-[#FFC531] p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div>
            <p className="font-display font-extrabold text-sm text-[#131711]">
              Carrega a tua carteira num Agente
            </p>
            <p className="text-xs text-[#5A6056] mt-0.5">
              Deposita Kwanzas num agente perto de ti para começar a enviar e pagar.
            </p>
          </div>
          <span className="px-3 py-2 rounded-xl bg-[#0B6B3A] text-[#F7F5EF] text-xs font-bold shrink-0">
            Depositar
          </span>
        </button>
      ) : null}

      {/* 4 Big Primary Shortcuts */}
      <section aria-label="Atalhos rápidos" className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('send')}
          className="min-h-[82px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] p-4 flex items-center gap-3 shadow-xs cursor-pointer text-left"
        >
          <span className="w-12 h-12 rounded-2xl bg-[#131711]/10 flex items-center justify-center shrink-0">
            <Send className="w-6 h-6 text-[#131711]" strokeWidth={2.3} />
          </span>
          <div>
            <span className="block font-display font-extrabold text-base leading-tight">Enviar</span>
            <span className="block text-xs font-medium text-[#131711]/80 mt-0.5">Para telemóvel</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('receive')}
          className="min-h-[82px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] active:bg-[#E6F2EB] text-[#131711] p-4 flex items-center gap-3 cursor-pointer text-left"
        >
          <span className="w-12 h-12 rounded-2xl bg-[#E6F2EB] flex items-center justify-center shrink-0">
            <QrCode className="w-6 h-6 text-[#0B6B3A]" strokeWidth={2.3} />
          </span>
          <div>
            <span className="block font-display font-extrabold text-base leading-tight">Receber</span>
            <span className="block text-xs font-medium text-[#5A6056] mt-0.5">O meu QR</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pay')}
          className="min-h-[82px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] active:bg-[#E6F2EB] text-[#131711] p-4 flex items-center gap-3 cursor-pointer text-left"
        >
          <span className="w-12 h-12 rounded-2xl bg-[#E6F2EB] flex items-center justify-center shrink-0">
            <ScanLine className="w-6 h-6 text-[#0B6B3A]" strokeWidth={2.3} />
          </span>
          <div>
            <span className="block font-display font-extrabold text-base leading-tight">Pagar</span>
            <span className="block text-xs font-medium text-[#5A6056] mt-0.5">Ler QR ou banca</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('agents')}
          className="min-h-[82px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] active:bg-[#E6F2EB] text-[#131711] p-4 flex items-center gap-3 cursor-pointer text-left"
        >
          <span className="w-12 h-12 rounded-2xl bg-[#E6F2EB] flex items-center justify-center shrink-0">
            <Store className="w-6 h-6 text-[#0B6B3A]" strokeWidth={2.3} />
          </span>
          <div>
            <span className="block font-display font-extrabold text-base leading-tight">Agentes</span>
            <span className="block text-xs font-medium text-[#5A6056] mt-0.5">Dinheiro vivo</span>
          </div>
        </button>
      </section>

      {/* Virtual Dollar Card Banner */}
      <button
        type="button"
        onClick={() => onNavigate('card')}
        className="w-full min-h-[72px] rounded-2xl bg-[#131711] text-[#F7F5EF] p-4 flex items-center justify-between gap-3 cursor-pointer text-left active:scale-[0.99] transition-transform"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[#0B6B3A] flex items-center justify-center shrink-0">
            <CreditCard className="w-6 h-6 text-[#FFC531]" />
          </div>
          <div className="min-w-0">
            <p className="font-display font-extrabold text-sm text-[#F7F5EF]">
              Cartão Virtual em Dólares
            </p>
            <p className="text-xs text-[#F7F5EF]/75 truncate">
              Shein, Netflix, anúncios • Saldo{' '}
              <strong className="text-[#FFC531]">
                {state.hideBalances ? '••••' : formatUsd(state.virtualCard.balanceUsd)}
              </strong>
            </p>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-[#FFC531] shrink-0" />
      </button>

      {/* Recent Activity */}
      <section className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-extrabold text-base text-[#131711] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0B6B3A]" />
            <span>Últimos movimentos</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-bold text-[#0B6B3A] px-2.5 py-1.5 rounded-lg hover:bg-[#E6F2EB] cursor-pointer"
          >
            Ver tudo
          </button>
        </div>

        {recentTxs.length === 0 ? (
          <div className="py-4 text-center">
            <p className="text-sm font-bold text-[#131711]">Ainda sem movimentos</p>
            <p className="text-xs text-[#5A6056] mt-0.5">
              Deposita num agente ou recebe via QR para veres as tuas operações aqui.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F0ECE2]">
            {recentTxs.map((tx) => {
              const isIn = tx.amountKz > 0;
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="w-full py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isIn ? 'bg-[#E6F2EB] text-[#0B6B3A]' : 'bg-[#F7F5EF] text-[#131711]'
                      }`}
                    >
                      {isIn ? (
                        <ArrowDownLeft className="w-5 h-5" />
                      ) : (
                        <ArrowUpRight className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-sm font-bold text-[#131711] truncate">{tx.title}</p>
                        {tx.isOffline ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#FFF5D6] text-[#805B00] text-[10px] font-bold">
                            <WifiOff className="w-2.5 h-2.5" />
                            Offline
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-[#5A6056] truncate">{formatTimeLabel(tx.createdAt)}</p>
                    </div>
                  </div>

                  <span
                    className={`font-display font-extrabold text-sm tabular-nums shrink-0 ${
                      isIn ? 'text-[#0B6B3A]' : 'text-[#131711]'
                    }`}
                  >
                    {isIn ? `+${formatKz(tx.amountKz)}` : formatKz(tx.amountKz)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Connection Mode Switcher Modal */}
      {modeSheetOpen ? (
        <div
          className="fixed inset-0 z-50 bg-[#131711]/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Escolher modo de ligação"
        >
          <div className="w-full max-w-[420px] bg-[#F7F5EF] rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 animate-sheet-up">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-extrabold text-lg text-[#131711]">
                Estado da ligação
              </h3>
              <button
                type="button"
                onClick={() => setModeSheetOpen(false)}
                aria-label="Fechar"
                className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {(['online', 'no_data', 'offline'] as ConnectionMode[]).map((m) => {
                const info = MODE_META[m];
                const Icon = info.Icon;
                const active = state.connectionMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      onSetMode(m);
                      setModeSheetOpen(false);
                    }}
                    className={`w-full rounded-2xl p-4 border-2 text-left flex items-start gap-3 cursor-pointer transition-colors ${
                      active
                        ? 'border-[#0B6B3A] bg-[#E6F2EB]'
                        : 'border-[#E5DFD2] bg-[#FFFFFF]'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-xl bg-[#0B6B3A] text-[#FFC531] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-display font-extrabold text-base text-[#131711]">
                        {info.label} {active ? '(Actual)' : ''}
                      </p>
                      <p className="text-xs text-[#5A6056] mt-0.5 leading-relaxed">{info.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Bolso Offline Sheet */}
      {pocketSheetOpen ? (
        <div
          className="fixed inset-0 z-50 bg-[#131711]/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Gerir Bolso Offline"
        >
          <div className="w-full max-w-[420px] bg-[#F7F5EF] rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 animate-sheet-up">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-extrabold text-lg text-[#131711]">
                Gerir Bolso Offline
              </h3>
              <button
                type="button"
                onClick={() => setPocketSheetOpen(false)}
                aria-label="Fechar"
                className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#5A6056] mb-4">
              Guarda Kwanzas aqui para poderes pagar na praça mesmo quando não há rede ou saldo de internet.
            </p>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#EAE5D9] mb-4">
              <button
                type="button"
                onClick={() => {
                  setPocketDirection('to_offline');
                  setPocketFeedback('');
                }}
                className={`min-h-[44px] rounded-xl text-xs font-bold cursor-pointer ${
                  pocketDirection === 'to_offline'
                    ? 'bg-[#0B6B3A] text-[#F7F5EF]'
                    : 'text-[#131711]'
                }`}
              >
                Pôr no Bolso Offline
              </button>
              <button
                type="button"
                onClick={() => {
                  setPocketDirection('to_main');
                  setPocketFeedback('');
                }}
                className={`min-h-[44px] rounded-xl text-xs font-bold cursor-pointer ${
                  pocketDirection === 'to_main'
                    ? 'bg-[#0B6B3A] text-[#F7F5EF]'
                    : 'text-[#131711]'
                }`}
              >
                Tirar para Principal
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-4">
              {[2000, 5000, 10000, 15000].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setPocketAmount(v);
                    setPocketFeedback('');
                  }}
                  className={`min-h-[50px] rounded-2xl font-display font-extrabold text-base border-2 cursor-pointer tabular-nums ${
                    pocketAmount === v
                      ? 'border-[#0B6B3A] bg-[#E6F2EB] text-[#0B6B3A]'
                      : 'border-[#E5DFD2] bg-[#FFFFFF] text-[#131711]'
                  }`}
                >
                  {formatKz(v)}
                </button>
              ))}
            </div>

            {pocketFeedback ? (
              <p className="text-xs font-semibold text-[#C83E2B] mb-3">{pocketFeedback}</p>
            ) : null}

            <button
              type="button"
              disabled={pocketBusy}
              onClick={() => void handlePocketSubmit()}
              className="w-full min-h-[56px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base cursor-pointer disabled:opacity-60"
            >
              {pocketBusy
                ? 'A actualizar...'
                : pocketDirection === 'to_offline'
                  ? `Carregar ${formatKz(pocketAmount)} no Bolso`
                  : `Devolver ${formatKz(pocketAmount)} ao Principal`}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

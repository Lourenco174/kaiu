import React, { useState, lazy, Suspense } from 'react';
import {
  Send,
  ScanLine,
  Store,
  Users,
  CreditCard,
  Eye,
  EyeOff,
  Wifi,
  WifiOff,
  SignalLow,
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  X,
  RefreshCw,
  Plus,
} from 'lucide-react';
import { KaiuLogo } from '../components/KaiuLogo';

const LazyQrCodeSvg = lazy(() =>
  import('../components/QrCodeSvg').then((m) => ({ default: m.QrCodeSvg }))
);
import {
  ActionResult,
  ConnectionMode,
  Contact,
  KaiuState,
  ScreenRoute,
} from '../types/kaiu';
import {
  extractLocalDigits,
  formatKz,
  formatTimeLabel,
  formatUsd,
} from '../utils/format';

interface HomeScreenProps {
  state: KaiuState;
  syncing: boolean;
  onSyncNow: () => void;
  onNavigate: (route: ScreenRoute) => void;
  onQuickSendContact: (contact: Contact) => void;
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
    dotClass: string;
    pillClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  online: {
    label: 'Online',
    desc: 'Ligado à rede. Saldo e envios sincronizam em tempo real entre telemóveis.',
    dotClass: 'bg-[#0B6B3A]',
    pillClass: 'bg-[#FFFFFF] text-[#131711] border-[#E5DFD2]',
    Icon: Wifi,
  },
  no_data: {
    label: 'Sem dados',
    desc: 'Sem saldo de internet. Usa o canal leve ou o menu USSD *404#.',
    dotClass: 'bg-[#D99B00]',
    pillClass: 'bg-[#FFF5D6] text-[#805B00] border-[#FFC531]',
    Icon: SignalLow,
  },
  offline: {
    label: 'Offline',
    desc: 'Sem rede nenhuma. Os pagamentos saem do Bolso Offline e sincronizam quando a rede voltar.',
    dotClass: 'bg-[#FFC531]',
    pillClass: 'bg-[#131711] text-[#FFC531] border-[#131711]',
    Icon: WifiOff,
  },
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  state,
  syncing,
  onSyncNow,
  onNavigate,
  onQuickSendContact,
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
  const recentTxs = state.transactions.slice(0, 4);
  const quickContacts = state.contacts.slice(0, 3);
  const digits = extractLocalDigits(state.user.phone);
  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://kaiu-seven.vercel.app';
  const myQrUrl = `${origin}/?pay=${digits}`;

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
    <div className="px-4 pt-4 pb-8 space-y-5">
      {/* Proposal 3 Header: KAIU Wordmark + Sync + Online Pill */}
      <header className="flex items-center justify-between gap-2">
        <KaiuLogo variant="wordmark" size={34} />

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
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-bold cursor-pointer shadow-2xs ${modeInfo.pillClass}`}
          >
            <span className={`w-2 h-2 rounded-full ${modeInfo.dotClass}`} />
            <span>{modeInfo.label}</span>
          </button>
        </div>
      </header>

      {/* Pending offline sync notice */}
      {state.pendingOfflineOps.length > 0 ? (
        <div className="rounded-2xl bg-[#FFF5D6] border border-[#FFC531] px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-xs font-bold text-[#131711]">
            {state.pendingOfflineOps.length} operação(ões) Offline à espera de rede.
          </p>
          {state.connectionMode !== 'offline' ? (
            <button
              type="button"
              onClick={onSyncNow}
              className="px-3 py-1.5 rounded-full bg-[#0B6B3A] text-[#F7F5EF] text-xs font-bold shrink-0 cursor-pointer"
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
                ? 'Modo Offline activo'
                : 'A funcionar sem saldo de dados'}
            </p>
            <p className="text-xs text-[#5A6056] mt-0.5">
              {state.connectionMode === 'offline'
                ? 'Pagamentos saem do Bolso Offline.'
                : 'Usa também o menu leve *404#.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenUssd}
            className="px-3 py-2 rounded-full bg-[#131711] text-[#FFC531] text-xs font-bold shrink-0 cursor-pointer"
          >
            Abrir *404#
          </button>
        </div>
      ) : null}

      {/* Proposal 3 Hero Card: Balance + Live Mini Receber QR + Bolso Offline Strip */}
      <section className="rounded-[26px] bg-[#0B6B3A] text-[#F7F5EF] p-5 shadow-md">
        <div className="flex items-center justify-between gap-3">
          {/* Left: Saldo disponível */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#F7F5EF]/85">
                Saldo disponível
              </span>
              <button
                type="button"
                onClick={onToggleHide}
                aria-label={state.hideBalances ? 'Mostrar saldo' : 'Esconder saldo'}
                className="w-7 h-7 rounded-full bg-[#08502B] flex items-center justify-center text-[#F7F5EF]/90 cursor-pointer"
              >
                {state.hideBalances ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <p className="font-display font-extrabold text-[32px] leading-tight tracking-tight text-[#F7F5EF] tabular-nums mt-1.5">
              {state.hideBalances ? '•••••• Kz' : formatKz(state.user.balanceKz)}
            </p>

            <p className="text-xs text-[#F7F5EF]/75 truncate mt-1.5">
              {state.user.name}
            </p>
          </div>

          {/* Right: Tap-to-expand Real Mini QR Card ("Receber QR") */}
          <button
            type="button"
            onClick={() => onNavigate('receive')}
            aria-label="Abrir o meu código QR para receber"
            className="shrink-0 bg-[#FFFFFF] rounded-2xl p-2 shadow-sm flex flex-col items-center cursor-pointer active:scale-95 transition-transform"
          >
            <Suspense
              fallback={
                <div className="w-[68px] h-[68px] rounded-xl bg-[#F7F5EF] animate-pulse" />
              }
            >
              <LazyQrCodeSvg value={myQrUrl} size={68} compact />
            </Suspense>
            <span className="text-[10px] font-bold text-[#131711] mt-1 leading-none">
              Receber QR
            </span>
          </button>
        </div>

        {/* Bottom strip: Bolso Offline */}
        <div className="mt-4 pt-3.5 border-t border-[#F7F5EF]/15 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Wallet className="w-4 h-4 text-[#F7F5EF]/85 shrink-0" />
            <span className="text-xs font-medium text-[#F7F5EF]/85 truncate">
              Bolso Offline:{' '}
              <strong className="font-display font-extrabold text-sm text-[#FFC531] tabular-nums">
                {state.hideBalances ? '•••• Kz' : formatKz(state.user.offlineBalanceKz)}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setPocketFeedback('');
              setPocketSheetOpen(true);
            }}
            className="px-3 py-1.5 rounded-full bg-[#08502B] border border-[#F7F5EF]/15 text-[#F7F5EF] text-xs font-bold shrink-0 cursor-pointer active:scale-95 transition-transform"
          >
            Carregar
          </button>
        </div>
      </section>

      {/* Helpful deposit prompt when balance is 0 */}
      {state.user.balanceKz === 0 && state.user.offlineBalanceKz === 0 ? (
        <button
          type="button"
          onClick={() => onNavigate('agents')}
          className="w-full rounded-2xl bg-[#FFF5D6] border border-[#FFC531] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <p className="text-xs font-bold text-[#131711]">
            Deposita Kwanzas num Agente perto de ti para começar.
          </p>
          <span className="px-3 py-1.5 rounded-full bg-[#0B6B3A] text-[#F7F5EF] text-xs font-bold shrink-0">
            Depositar
          </span>
        </button>
      ) : null}

      {/* Proposal 3 Signature Dual Pill CTAs: Enviar Dinheiro + Pagar com QR */}
      <section aria-label="Acções principais" className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('send')}
          className="min-h-[58px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-[15px] px-4 flex items-center justify-center gap-2 shadow-xs cursor-pointer"
        >
          <Send className="w-5 h-5 shrink-0" strokeWidth={2.3} />
          <span>Enviar Dinheiro</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pay')}
          className="min-h-[58px] rounded-full bg-[#0B6B3A] active:bg-[#08502B] text-[#F7F5EF] font-display font-extrabold text-[15px] px-4 flex items-center justify-center gap-2 shadow-xs cursor-pointer"
        >
          <ScanLine className="w-5 h-5 shrink-0 text-[#FFC531]" strokeWidth={2.3} />
          <span>Pagar com QR</span>
        </button>
      </section>

      {/* Proposal 3 Circular Quick Strip: Transferência Rápida */}
      <section aria-label="Transferência rápida" className="space-y-3">
        <h2 className="font-display font-extrabold text-base text-[#131711]">
          Transferência Rápida
        </h2>

        <div className="flex items-start gap-3.5 overflow-x-auto no-scrollbar pb-1">
          {/* Real registered KAIU contacts */}
          {quickContacts.map((contact) => (
            <button
              key={contact.id}
              type="button"
              onClick={() => onQuickSendContact(contact)}
              className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 cursor-pointer group"
            >
              <span className="w-14 h-14 rounded-full bg-[#EAE5D9] group-active:bg-[#D9D2C2] text-[#0B6B3A] font-display font-extrabold text-base flex items-center justify-center">
                {contact.initials}
              </span>
              <span className="text-xs font-semibold text-[#131711] truncate w-full text-center">
                {contact.name.split(' ')[0]}
              </span>
            </button>
          ))}

          {/* Quick +244 shortcut if < 3 contacts */}
          {quickContacts.length < 3 ? (
            <button
              type="button"
              onClick={() => onNavigate('send')}
              className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 cursor-pointer"
            >
              <span className="w-14 h-14 rounded-full bg-[#FFFFFF] border-2 border-dashed border-[#C9C1B0] text-[#0B6B3A] flex items-center justify-center">
                <Plus className="w-6 h-6" />
              </span>
              <span className="text-xs font-semibold text-[#5A6056] truncate w-full text-center">
                +244
              </span>
            </button>
          ) : null}

          {/* Agentes shortcut circle (Congolenses) */}
          <button
            type="button"
            onClick={() => onNavigate('agents')}
            className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 cursor-pointer"
          >
            <span className="w-14 h-14 rounded-full bg-[#FFF5D6] border border-[#FFC531]/60 text-[#9A6E00] flex items-center justify-center">
              <Store className="w-6 h-6" />
            </span>
            <span className="text-xs font-semibold text-[#131711] truncate w-full text-center">
              Agentes
            </span>
          </button>

          {/* Kixikila shortcut circle */}
          <button
            type="button"
            onClick={() => onNavigate('groups')}
            className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 cursor-pointer"
          >
            <span className="w-14 h-14 rounded-full bg-[#0B6B3A] text-[#F7F5EF] flex items-center justify-center">
              <Users className="w-6 h-6" />
            </span>
            <span className="text-xs font-semibold text-[#131711] truncate w-full text-center">
              Kixikila
            </span>
          </button>

          {/* Cartão Virtual USD shortcut circle */}
          <button
            type="button"
            onClick={() => onNavigate('card')}
            className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 cursor-pointer"
          >
            <span className="w-14 h-14 rounded-full bg-[#131711] text-[#FFC531] flex items-center justify-center">
              <CreditCard className="w-6 h-6" />
            </span>
            <span className="text-xs font-semibold text-[#131711] truncate w-full text-center">
              {state.hideBalances ? 'Cartão' : formatUsd(state.virtualCard.balanceUsd)}
            </span>
          </button>
        </div>
      </section>

      {/* Proposal 3 Recent Activity: Floating Crisp White Individual Cards */}
      <section aria-label="Atividade Recente" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-extrabold text-base text-[#131711]">
            Atividade Recente
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-bold text-[#0B6B3A] px-2.5 py-1 rounded-full hover:bg-[#E6F2EB] cursor-pointer"
          >
            Ver tudo
          </button>
        </div>

        {recentTxs.length === 0 ? (
          <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-5 text-center">
            <p className="text-sm font-bold text-[#131711]">Ainda sem movimentos</p>
            <p className="text-xs text-[#5A6056] mt-1">
              As tuas transferências, pagamentos por QR e depósitos aparecem aqui.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentTxs.map((tx) => {
              const isIn = tx.amountKz > 0;
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="w-full rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] px-4 py-3.5 flex items-center justify-between gap-3 text-left shadow-[0_1px_4px_rgba(19,23,17,0.04)] active:bg-[#F7F5EF] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
                        isIn
                          ? 'bg-[#E6F2EB] text-[#0B6B3A]'
                          : 'bg-[#F3EFE6] text-[#131711]'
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
                        <p className="text-sm font-bold text-[#131711] truncate">
                          {tx.title}
                        </p>
                        {tx.isOffline ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#FFF5D6] text-[#805B00] text-[10px] font-bold">
                            <WifiOff className="w-2.5 h-2.5" />
                            Offline
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-[#5A6056] truncate mt-0.5">
                        {formatTimeLabel(tx.createdAt)}
                      </p>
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
                    <div className="w-11 h-11 rounded-full bg-[#0B6B3A] text-[#FFC531] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-display font-extrabold text-base text-[#131711]">
                        {info.label} {active ? '(Actual)' : ''}
                      </p>
                      <p className="text-xs text-[#5A6056] mt-0.5 leading-relaxed">
                        {info.desc}
                      </p>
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

            <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#EAE5D9] mb-4">
              <button
                type="button"
                onClick={() => {
                  setPocketDirection('to_offline');
                  setPocketFeedback('');
                }}
                className={`min-h-[44px] rounded-full text-xs font-bold cursor-pointer ${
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
                className={`min-h-[44px] rounded-full text-xs font-bold cursor-pointer ${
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
              className="w-full min-h-[56px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base cursor-pointer disabled:opacity-60"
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

import React, { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Copy,
  Check,
  Lock,
  Unlock,
  PlusCircle,
  ShoppingBag,
  Tv,
  Megaphone,
  X,
} from 'lucide-react';
import { ActionResult, KaiuCelebration, KaiuState } from '../types/kaiu';
import { KaiuLogo } from '../components/KaiuLogo';
import { formatKz, formatUsd } from '../utils/format';

interface VirtualCardScreenProps {
  state: KaiuState;
  onBack: () => void;
  onTopUp: (amountUsd: number) => Promise<ActionResult>;
  onSpend: (merchant: string, amountUsd: number) => Promise<ActionResult>;
  onToggleFreeze: () => Promise<void>;
  onCelebrate: (c: KaiuCelebration) => void;
}

const ONLINE_SERVICES = [
  { label: 'Shein', desc: 'Compras de roupa internacional', amountUsd: 14.0, Icon: ShoppingBag },
  { label: 'Netflix', desc: 'Subscrição mensal', amountUsd: 7.99, Icon: Tv },
  { label: 'Anúncios (Instagram/Facebook)', desc: 'Promover vendas da tua banca', amountUsd: 10.0, Icon: Megaphone },
];

export const VirtualCardScreen: React.FC<VirtualCardScreenProps> = ({
  state,
  onBack,
  onTopUp,
  onSpend,
  onToggleFreeze,
  onCelebrate,
}) => {
  const [revealNumber, setRevealNumber] = useState(false);
  const [copied, setCopied] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [topUpUsd, setTopUpUsd] = useState(10);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const card = state.virtualCard;
  const maskedNumber = `4532  ••••  ••••  ${card.last4}`;

  const handleCopy = () => {
    try {
      navigator.clipboard?.writeText(card.numberFull.replace(/\s/g, ''));
    } catch {
      // ignore
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleConfirmTopUp = async () => {
    setBusy(true);
    setFeedback('');
    try {
      const res = await onTopUp(topUpUsd);
      if (!res.ok) {
        setFeedback(res.message || 'Não foi possível carregar agora.');
        return;
      }
      setTopUpOpen(false);
      const costKz = Math.round(topUpUsd * card.exchangeRateKzPerUsd);
      onCelebrate({
        title: 'KAIU!',
        amountLabel: `+${formatUsd(topUpUsd)}`,
        recipientLabel: 'Cartão Virtual carregado',
        subDetail: `Convertido de ${formatKz(costKz)}`,
        voiceText: `KAIU! Carregou ${topUpUsd} dólares no teu Cartão Virtual.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePayService = async (label: string, amountUsd: number) => {
    setBusy(true);
    setFeedback('');
    try {
      const res = await onSpend(label, amountUsd);
      if (!res.ok) {
        setFeedback(res.message || 'Pagamento não concluído.');
        return;
      }
      onCelebrate({
        title: 'KAIU!',
        amountLabel: formatUsd(amountUsd),
        recipientLabel: `Pagamento online • ${label}`,
        subDetail: 'Pago com Cartão Virtual KAIU',
        voiceText: `KAIU! Pagamento online em ${label} confirmado com sucesso.`,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="px-4 pt-4 pb-6 space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="w-11 h-11 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="font-display font-extrabold text-xl text-[#131711]">
            Cartão Virtual (USD)
          </h1>
          <p className="text-xs text-[#5A6056]">
            Compra na Shein, Netflix ou paga anúncios sem conta bancária
          </p>
        </div>
      </div>

      <div
        className={`rounded-[26px] p-5 text-[#F7F5EF] relative overflow-hidden shadow-lg transition-opacity ${
          card.frozen ? 'bg-[#3C423B] opacity-90' : 'bg-[#0B6B3A]'
        }`}
      >
        <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-[#08502B]/70 pointer-events-none" />
        <div className="absolute -right-4 bottom-8 w-16 h-16 rounded-full bg-[#FFC531]/20 pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between">
          <KaiuLogo variant="wordmark" size={30} wordmarkTone="light" invertedIcon />
          <span className="px-2.5 py-1 rounded-full bg-[#FFC531] text-[#131711] text-[11px] font-extrabold uppercase tracking-wider">
            {card.frozen ? 'Bloqueado' : 'USD Virtual'}
          </span>
        </div>

        <div className="relative z-10 mt-5">
          <p className="text-xs text-[#F7F5EF]/75">Saldo disponível no cartão</p>
          <p className="font-display font-extrabold text-4xl text-[#FFC531] tabular-nums mt-0.5">
            {formatUsd(card.balanceUsd)}
          </p>
        </div>

        <div className="relative z-10 mt-5">
          <p className="font-mono text-lg tracking-widest text-[#F7F5EF] tabular-nums">
            {revealNumber ? card.numberFull : maskedNumber}
          </p>
        </div>

        <div className="relative z-10 mt-4 pt-3 border-t border-[#F7F5EF]/15 flex items-end justify-between text-xs">
          <div>
            <p className="text-[#F7F5EF]/65 text-[10px] uppercase">Titular</p>
            <p className="font-bold tracking-wide">{card.cardholder}</p>
          </div>
          <div className="flex gap-5 tabular-nums">
            <div>
              <p className="text-[#F7F5EF]/65 text-[10px] uppercase">Validade</p>
              <p className="font-bold">{card.expiry}</p>
            </div>
            <div>
              <p className="text-[#F7F5EF]/65 text-[10px] uppercase">CVV</p>
              <p className="font-bold">{revealNumber ? card.cvv : '•••'}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => setRevealNumber((v) => !v)}
          className="min-h-[64px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-2.5 flex flex-col items-center justify-center gap-1 cursor-pointer"
        >
          {revealNumber ? (
            <EyeOff className="w-5 h-5 text-[#0B6B3A]" />
          ) : (
            <Eye className="w-5 h-5 text-[#0B6B3A]" />
          )}
          <span className="text-xs font-bold text-[#131711]">
            {revealNumber ? 'Esconder' : 'Ver dados'}
          </span>
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="min-h-[64px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-2.5 flex flex-col items-center justify-center gap-1 cursor-pointer"
        >
          {copied ? (
            <Check className="w-5 h-5 text-[#0B6B3A]" />
          ) : (
            <Copy className="w-5 h-5 text-[#0B6B3A]" />
          )}
          <span className="text-xs font-bold text-[#131711]">
            {copied ? 'Copiado!' : 'Copiar nº'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void onToggleFreeze()}
          className="min-h-[64px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-2.5 flex flex-col items-center justify-center gap-1 cursor-pointer"
        >
          {card.frozen ? (
            <Unlock className="w-5 h-5 text-[#0B6B3A]" />
          ) : (
            <Lock className="w-5 h-5 text-[#C83E2B]" />
          )}
          <span className="text-xs font-bold text-[#131711]">
            {card.frozen ? 'Desbloquear' : 'Bloquear'}
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          setFeedback('');
          setTopUpOpen(true);
        }}
        className="w-full min-h-[58px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer shadow-sm"
      >
        <PlusCircle className="w-5 h-5" />
        <span>Carregar dólares com Kwanzas</span>
      </button>

      {feedback ? (
        <div className="rounded-2xl bg-[#FDECE9] border border-[#C83E2B]/30 px-4 py-3 text-xs font-semibold text-[#C83E2B]">
          {feedback}
        </div>
      ) : null}

      <section className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-3">
        <div>
          <h2 className="font-display font-extrabold text-base text-[#131711]">
            Pagamentos rápidos online
          </h2>
          <p className="text-xs text-[#5A6056]">
            Usa o saldo em dólares do teu cartão em serviços internacionais
          </p>
        </div>

        <div className="space-y-2.5">
          {ONLINE_SERVICES.map(({ label, desc, amountUsd, Icon }) => (
            <button
              key={label}
              type="button"
              disabled={busy}
              onClick={() => void handlePayService(label, amountUsd)}
              className="w-full min-h-[64px] rounded-2xl bg-[#F7F5EF] active:bg-[#E6F2EB] border border-[#E5DFD2] px-3.5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-60"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#0B6B3A] text-[#FFC531] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#131711] truncate">{label}</p>
                  <p className="text-xs text-[#5A6056] truncate">{desc}</p>
                </div>
              </div>
              <span className="font-display font-extrabold text-sm text-[#0B6B3A] tabular-nums shrink-0">
                {formatUsd(amountUsd)}
              </span>
            </button>
          ))}
        </div>
      </section>

      {topUpOpen ? (
        <div
          className="fixed inset-0 z-50 bg-[#131711]/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Carregar Cartão Virtual"
        >
          <div className="w-full max-w-[420px] bg-[#F7F5EF] rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 animate-sheet-up space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-lg text-[#131711]">
                Carregar dólares
              </h3>
              <button
                type="button"
                onClick={() => setTopUpOpen(false)}
                aria-label="Fechar"
                className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#5A6056]">
              Câmbio: <strong>$1 USD = {formatKz(card.exchangeRateKzPerUsd)}</strong> • Saldo principal:{' '}
              {formatKz(state.user.balanceKz)}
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              {[5, 10, 20, 50].map((usd) => (
                <button
                  key={usd}
                  type="button"
                  onClick={() => setTopUpUsd(usd)}
                  className={`min-h-[62px] rounded-2xl border-2 p-3 text-center cursor-pointer ${
                    topUpUsd === usd
                      ? 'border-[#0B6B3A] bg-[#E6F2EB]'
                      : 'border-[#E5DFD2] bg-[#FFFFFF]'
                  }`}
                >
                  <span className="block font-display font-extrabold text-lg text-[#131711] tabular-nums">
                    +{formatUsd(usd)}
                  </span>
                  <span className="block text-xs text-[#5A6056] tabular-nums">
                    {formatKz(usd * card.exchangeRateKzPerUsd)}
                  </span>
                </button>
              ))}
            </div>

            {feedback ? (
              <p className="text-xs font-semibold text-[#C83E2B]">{feedback}</p>
            ) : null}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmTopUp()}
              className="w-full min-h-[58px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base cursor-pointer disabled:opacity-60"
            >
              {busy ? 'A converter...' : `Carregar ${formatUsd(topUpUsd)} agora`}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

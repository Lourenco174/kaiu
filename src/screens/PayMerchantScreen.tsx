import React, { useState } from 'react';
import { ArrowLeft, ScanLine, Store, WifiOff, CheckCircle2 } from 'lucide-react';
import { KaiuCelebration, KaiuState, Merchant } from '../types/kaiu';
import { formatKz, formatKzNumber } from '../utils/format';
import { PinModal } from '../components/PinModal';

interface PayMerchantScreenProps {
  state: KaiuState;
  onBack: () => void;
  onPayMerchant: (params: {
    merchantName: string;
    location: string;
    amountKz: number;
  }) => { ok: boolean; message?: string };
  onCelebrate: (c: KaiuCelebration) => void;
}

export const PayMerchantScreen: React.FC<PayMerchantScreenProps> = ({
  state,
  onBack,
  onPayMerchant,
  onCelebrate,
}) => {
  const [selectedMerchant, setSelectedMerchant] = useState<Merchant | null>(null);
  const [scanning, setScanning] = useState(false);
  const [amountText, setAmountText] = useState('');
  const [error, setError] = useState('');
  const [pinOpen, setPinOpen] = useState(false);

  const numericAmount = Number(amountText.replace(/\D/g, '')) || 0;
  const isOffline = state.connectionMode === 'offline';

  const triggerSimulatedScan = (merchant: Merchant) => {
    setScanning(true);
    setError('');
    window.setTimeout(() => {
      setScanning(false);
      setSelectedMerchant(merchant);
      setAmountText(String(merchant.suggestedAmountKz));
    }, 550);
  };

  const handleAskPin = () => {
    if (!selectedMerchant) return;
    if (numericAmount < 50) {
      setError('Escreve um valor válido para pagar.');
      return;
    }
    const available = isOffline
      ? state.user.offlineBalanceKz
      : state.user.balanceKz;
    if (numericAmount > available) {
      setError(
        isOffline
          ? 'O Bolso Offline não chega para pagar este valor.'
          : 'O saldo principal não chega para pagar este valor.'
      );
      return;
    }
    setError('');
    setPinOpen(true);
  };

  const confirmPayment = () => {
    if (!selectedMerchant) return;
    setPinOpen(false);
    const res = onPayMerchant({
      merchantName: selectedMerchant.name,
      location: selectedMerchant.location,
      amountKz: numericAmount,
    });
    if (!res.ok) {
      setError(res.message || 'Não foi possível concluir o pagamento.');
      return;
    }
    onCelebrate({
      title: 'KAIU!',
      amountLabel: formatKz(numericAmount),
      recipientLabel: `Pago em ${selectedMerchant.name}`,
      subDetail: selectedMerchant.location,
      isOffline: state.connectionMode !== 'online',
      voiceText: `KAIU! Pagou ${formatKzNumber(numericAmount)} Kwanzas em ${selectedMerchant.name}.`,
    });
    setSelectedMerchant(null);
  };

  // Step 2: Merchant QR decoded -> confirm amount & PIN
  if (selectedMerchant) {
    return (
      <div className="px-4 pt-4 pb-6 space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedMerchant(null);
              setError('');
            }}
            aria-label="Voltar"
            className="w-11 h-11 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display font-extrabold text-xl text-[#131711]">
            Confirmar pagamento
          </h1>
        </div>

        <div className="rounded-[26px] bg-[#0B6B3A] text-[#F7F5EF] p-5 flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#FFC531] text-[#131711] flex items-center justify-center shrink-0">
            <Store className="w-7 h-7" />
          </div>
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#FFC531]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Comerciante verificado
            </span>
            <p className="font-display font-extrabold text-lg text-[#F7F5EF] leading-snug">
              {selectedMerchant.name}
            </p>
            <p className="text-xs text-[#F7F5EF]/80">
              {selectedMerchant.category} • {selectedMerchant.location}
            </p>
          </div>
        </div>

        <div className="rounded-3xl bg-[#FFFFFF] border-2 border-[#0B6B3A] p-5 text-center">
          <label htmlFor="merchant-amount" className="text-xs font-bold uppercase tracking-wider text-[#5A6056]">
            Valor a pagar
          </label>
          <div className="mt-2 flex items-baseline justify-center gap-2">
            <input
              id="merchant-amount"
              type="text"
              inputMode="numeric"
              value={numericAmount > 0 ? formatKzNumber(numericAmount) : ''}
              onChange={(e) => {
                setError('');
                setAmountText(e.target.value.replace(/\D/g, '').slice(0, 7));
              }}
              className="w-44 text-center bg-transparent font-display font-extrabold text-4xl text-[#131711] outline-none tabular-nums"
            />
            <span className="font-display font-extrabold text-2xl text-[#0B6B3A]">Kz</span>
          </div>
          <p className="text-xs text-[#5A6056] mt-2">
            {isOffline ? (
              <span className="inline-flex items-center gap-1 font-bold text-[#805B00]">
                <WifiOff className="w-3.5 h-3.5" /> Sai do Bolso Offline ({formatKz(state.user.offlineBalanceKz)})
              </span>
            ) : (
              <span>Saldo disponível: {formatKz(state.user.balanceKz)} • Taxa 0 Kz</span>
            )}
          </p>
        </div>

        {error ? (
          <div className="rounded-2xl bg-[#FDECE9] border border-[#C83E2B]/30 px-4 py-3 text-sm font-semibold text-[#C83E2B]">
            {error}
          </div>
        ) : null}

        <button
          type="button"
          onClick={handleAskPin}
          className="w-full min-h-[60px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-lg cursor-pointer shadow-sm"
        >
          Pagar {formatKz(numericAmount)} com PIN
        </button>

        <PinModal
          open={pinOpen}
          expectedPin={state.user.pin}
          title="Pagar comerciante"
          summaryLine={selectedMerchant.name}
          amountLabel={formatKz(numericAmount)}
          onConfirm={confirmPayment}
          onCancel={() => setPinOpen(false)}
        />
      </div>
    );
  }

  // Step 1: Simulated QR Scanner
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
            Pagar comerciante
          </h1>
          <p className="text-xs text-[#5A6056]">
            Aponta para o QR da banca ou loja
          </p>
        </div>
      </div>

      {/* Simulated camera viewfinder */}
      <div className="rounded-[28px] bg-[#131711] p-5 text-center relative overflow-hidden">
        <div className="relative mx-auto w-52 h-52 rounded-3xl border-2 border-[#F7F5EF]/25 bg-[#1E241C] flex flex-col items-center justify-center overflow-hidden">
          {/* Corner markers in Amarelo Caiu */}
          <span className="absolute top-3 left-3 w-7 h-7 border-t-4 border-l-4 border-[#FFC531] rounded-tl-xl" />
          <span className="absolute top-3 right-3 w-7 h-7 border-t-4 border-r-4 border-[#FFC531] rounded-tr-xl" />
          <span className="absolute bottom-3 left-3 w-7 h-7 border-b-4 border-l-4 border-[#FFC531] rounded-bl-xl" />
          <span className="absolute bottom-3 right-3 w-7 h-7 border-b-4 border-r-4 border-[#FFC531] rounded-br-xl" />

          {/* Sweeping laser line */}
          <div className="absolute top-4 left-4 right-4 h-1 rounded-full bg-[#FFC531] shadow-[0_0_12px_#FFC531] animate-scan-line" />

          <ScanLine className="w-14 h-14 text-[#F7F5EF]/50 mb-2" />
          <p className="text-xs font-bold text-[#F7F5EF]/80 px-4">
            {scanning ? 'A ler código QR...' : 'Câmara simulada pronta'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => triggerSimulatedScan(state.merchants[0])}
          className="mt-4 w-full min-h-[54px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base cursor-pointer"
        >
          {scanning ? 'A confirmar banca...' : 'Simular leitura de QR agora'}
        </button>
      </div>

      {/* Quick merchant QR presets */}
      <section className="space-y-2.5">
        <h2 className="font-display font-extrabold text-sm text-[#131711]">
          Ou toca num comerciante perto de ti
        </h2>
        <div className="space-y-2.5">
          {state.merchants.map((merchant) => (
            <button
              key={merchant.id}
              type="button"
              onClick={() => triggerSimulatedScan(merchant)}
              className="w-full min-h-[70px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] active:bg-[#E6F2EB] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#E6F2EB] text-[#0B6B3A] flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display font-extrabold text-sm text-[#131711] truncate">
                    {merchant.name}
                  </p>
                  <p className="text-xs text-[#5A6056] truncate">
                    {merchant.location} • {merchant.category}
                  </p>
                </div>
              </div>
              <span className="font-display font-extrabold text-sm text-[#0B6B3A] tabular-nums shrink-0">
                {formatKz(merchant.suggestedAmountKz)}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

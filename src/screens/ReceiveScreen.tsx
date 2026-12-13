import React, { useState } from 'react';
import { ArrowLeft, Copy, Check, Sparkles } from 'lucide-react';
import { KaiuCelebration, KaiuState } from '../types/kaiu';
import { QrCodeSvg } from '../components/QrCodeSvg';
import { extractLocalDigits, formatKz, formatKzNumber } from '../utils/format';

interface ReceiveScreenProps {
  state: KaiuState;
  onBack: () => void;
  onSimulateReceive: (senderName: string, amountKz: number) => { ok: boolean };
  onCelebrate: (c: KaiuCelebration) => void;
}

const PRESET_AMOUNTS = [0, 2000, 5000, 10000];

export const ReceiveScreen: React.FC<ReceiveScreenProps> = ({
  state,
  onBack,
  onSimulateReceive,
  onCelebrate,
}) => {
  const [amountText, setAmountText] = useState('5000');
  const [copied, setCopied] = useState(false);

  const numericAmount = Number(amountText.replace(/\D/g, '')) || 0;
  const digits = extractLocalDigits(state.user.phone);
  const qrPayload =
    numericAmount > 0
      ? `kaiu://pay/+244${digits}?amount=${numericAmount}&name=${encodeURIComponent(state.user.name)}`
      : `kaiu://pay/+244${digits}?name=${encodeURIComponent(state.user.name)}`;

  const handleCopy = () => {
    try {
      navigator.clipboard?.writeText(state.user.phone);
    } catch {
      // ignore
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSimulateIncoming = () => {
    const receiveAmount = numericAmount > 0 ? numericAmount : 5000;
    onSimulateReceive('Adão Miguel', receiveAmount);
    onCelebrate({
      title: 'KAIU!',
      amountLabel: `+${formatKz(receiveAmount)}`,
      recipientLabel: 'Recebido de Adão Miguel',
      subDetail: 'Entrou já no teu Saldo Principal',
      isOffline: state.connectionMode === 'offline',
      voiceText: `KAIU! Recebeu ${formatKzNumber(receiveAmount)} Kwanzas de Adão Miguel.`,
    });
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
            Receber dinheiro
          </h1>
          <p className="text-xs text-[#5A6056]">
            Mostra este código QR ou dá o teu número
          </p>
        </div>
      </div>

      {/* Dynamic QR card */}
      <div className="rounded-[28px] bg-[#0B6B3A] p-5 text-center text-[#F7F5EF] flex flex-col items-center">
        <p className="font-display font-extrabold text-lg text-[#F7F5EF]">
          {state.user.name}
        </p>
        <p className="text-sm text-[#FFC531] font-bold tabular-nums mb-4">
          {state.user.phone}
        </p>

        <QrCodeSvg value={qrPayload} size={200} />

        <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#08502B] text-sm font-bold text-[#F7F5EF] tabular-nums">
          <span>
            {numericAmount > 0
              ? `Valor no QR: ${formatKz(numericAmount)}`
              : 'Qualquer valor'}
          </span>
        </div>
      </div>

      {/* Editable amount */}
      <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-3">
        <label htmlFor="receive-amount" className="block text-sm font-bold text-[#131711]">
          Definir valor a cobrar (opcional)
        </label>
        <div className="flex items-center rounded-2xl bg-[#F7F5EF] border border-[#D4CEBE] focus-within:border-[#0B6B3A] px-4 min-h-[54px]">
          <input
            id="receive-amount"
            type="text"
            inputMode="numeric"
            value={numericAmount > 0 ? formatKzNumber(numericAmount) : ''}
            onChange={(e) => {
              const raw = e.target.value.replace(/\D/g, '').slice(0, 7);
              setAmountText(raw);
            }}
            placeholder="Livre (sem valor fixo)"
            className="w-full bg-transparent font-display font-extrabold text-xl text-[#131711] outline-none tabular-nums"
          />
          <span className="font-display font-extrabold text-lg text-[#0B6B3A]">Kz</span>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {PRESET_AMOUNTS.map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => setAmountText(val === 0 ? '' : String(val))}
              className={`min-h-[40px] rounded-xl text-xs font-bold cursor-pointer ${
                numericAmount === val
                  ? 'bg-[#0B6B3A] text-[#F7F5EF]'
                  : 'bg-[#F7F5EF] text-[#131711] border border-[#E5DFD2]'
              }`}
            >
              {val === 0 ? 'Livre' : formatKzNumber(val)}
            </button>
          ))}
        </div>
      </div>

      {/* Copy number & Simulate payment received */}
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={handleCopy}
          className="w-full min-h-[56px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-5 h-5 text-[#0B6B3A]" />
              <span className="text-[#0B6B3A]">Número copiado!</span>
            </>
          ) : (
            <>
              <Copy className="w-5 h-5 text-[#0B6B3A]" />
              <span>Copiar o meu número</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleSimulateIncoming}
          className="w-full min-h-[58px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer shadow-sm"
        >
          <Sparkles className="w-5 h-5" />
          <span>
            Simular cliente a pagar {formatKz(numericAmount > 0 ? numericAmount : 5000)}
          </span>
        </button>
      </div>
    </div>
  );
};

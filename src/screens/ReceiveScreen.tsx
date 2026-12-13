import React, { useState } from 'react';
import { ArrowLeft, Copy, Check, Share2 } from 'lucide-react';
import { KaiuState } from '../types/kaiu';
import { QrCodeSvg } from '../components/QrCodeSvg';
import { extractLocalDigits, formatKz, formatKzNumber } from '../utils/format';

interface ReceiveScreenProps {
  state: KaiuState;
  onBack: () => void;
}

const PRESET_AMOUNTS = [0, 2000, 5000, 10000];

export const ReceiveScreen: React.FC<ReceiveScreenProps> = ({ state, onBack }) => {
  const [amountText, setAmountText] = useState('');
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const numericAmount = Number(amountText.replace(/\D/g, '')) || 0;
  const digits = extractLocalDigits(state.user.phone);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://kaiu-seven.vercel.app';
  const payLink =
    numericAmount > 0
      ? `${origin}/?pay=${digits}&amount=${numericAmount}`
      : `${origin}/?pay=${digits}`;

  const handleCopyPhone = () => {
    try {
      navigator.clipboard?.writeText(state.user.phone);
    } catch {
      // ignore
    }
    setCopiedPhone(true);
    window.setTimeout(() => setCopiedPhone(false), 2000);
  };

  const handleShareLink = async () => {
    const shareText =
      numericAmount > 0
        ? `Paga-me ${formatKz(numericAmount)} na KAIU: ${payLink}`
        : `Envia-me na KAIU (${state.user.phone}): ${payLink}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Receber na KAIU',
          text: shareText,
          url: payLink,
        });
        return;
      }
      await navigator.clipboard?.writeText(payLink);
    } catch {
      // ignore cancelled share
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2200);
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
            Outro telemóvel pode ler este QR ou abrir o teu link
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

        <QrCodeSvg value={payLink} size={200} />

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

      {/* Share & Copy actions */}
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => void handleShareLink()}
          className="w-full min-h-[58px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer shadow-sm"
        >
          {copiedLink ? (
            <>
              <Check className="w-5 h-5" />
              <span>Link copiado! Envia por WhatsApp</span>
            </>
          ) : (
            <>
              <Share2 className="w-5 h-5" />
              <span>Partilhar link de pagamento</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleCopyPhone}
          className="w-full min-h-[56px] rounded-full bg-[#FFFFFF] border border-[#E5DFD2] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
        >
          {copiedPhone ? (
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
      </div>
    </div>
  );
};

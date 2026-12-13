import React, { useEffect, useState } from 'react';
import { Volume2, WifiOff, Check, ShieldCheck, Copy } from 'lucide-react';
import { KaiuCelebration } from '../types/kaiu';
import { playKaiuChime, speakKaiuConfirmation } from '../utils/audio';

interface KaiuSuccessScreenProps {
  celebration: KaiuCelebration | null;
  onClose: () => void;
}

export const KaiuSuccessScreen: React.FC<KaiuSuccessScreenProps> = ({
  celebration,
  onClose,
}) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  useEffect(() => {
    if (!celebration) return;
    playKaiuChime();
    const timer = window.setTimeout(() => {
      speakKaiuConfirmation(
        celebration.voiceText,
        () => setIsSpeaking(true),
        () => setIsSpeaking(false)
      );
    }, 320);

    return () => {
      window.clearTimeout(timer);
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, [celebration]);

  if (!celebration) return null;

  const replayVoice = () => {
    playKaiuChime();
    speakKaiuConfirmation(
      celebration.voiceText,
      () => setIsSpeaking(true),
      () => setIsSpeaking(false)
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#131711]/75 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirmação KAIU"
    >
      <div className="w-full max-w-[420px] min-h-dvh sm:min-h-[780px] sm:max-h-[860px] bg-[#0B6B3A] text-[#F7F5EF] sm:rounded-[34px] shadow-2xl flex flex-col justify-between px-6 py-9 overflow-y-auto no-scrollbar">
        {/* Top pill */}
        <div className="flex justify-center">
          {celebration.isOffline ? (
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#08502B] border border-[#F7F5EF]/20 text-xs font-semibold text-[#FFC531]">
              <WifiOff className="w-4 h-4" />
              Confirmado em Modo Offline
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#08502B] text-xs font-semibold text-[#F7F5EF]/90">
              <Check className="w-4 h-4 text-[#FFC531]" />
              Operação concluída
            </span>
          )}
        </div>

        <div className="flex flex-col items-center text-center my-auto py-4">
          <div className="relative w-36 h-36 flex items-center justify-center mb-4">
            <div className="relative w-32 h-32 rounded-[30px] bg-[#08502B] flex items-center justify-center border border-[#F7F5EF]/20">
              <div className="animate-coin-drop absolute top-[24px] left-[43px] w-[15px] h-[15px] rounded-full bg-[#FFC531]" />
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 1024 1024"
                width="128"
                height="128"
                aria-hidden="true"
                className="block"
              >
                <g
                  fill="none"
                  stroke="#F7F5EF"
                  strokeWidth="114"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M286 384V776" />
                  <path d="M286 618L520 384" />
                  <path d="M375 529L582 776L770 588" />
                </g>
              </svg>
            </div>
          </div>

          <h1 className="animate-kaiu-pop font-display font-extrabold text-5xl tracking-tight text-[#FFC531] leading-none">
            KAIU!
          </h1>

          <p className="font-display font-extrabold text-4xl text-[#F7F5EF] tabular-nums mt-4">
            {celebration.amountLabel}
          </p>

          <p className="text-lg font-semibold text-[#F7F5EF] mt-2">
            {celebration.recipientLabel}
          </p>

          {celebration.subDetail ? (
            <p className="text-sm text-[#F7F5EF]/80 mt-1">{celebration.subDetail}</p>
          ) : null}

          {celebration.pickupCode ? (
            <div className="mt-5 w-full bg-[#08502B] border border-[#FFC531]/50 rounded-2xl p-4">
              <p className="text-xs uppercase tracking-wider font-semibold text-[#FFC531]">
                Código para mostrar ao agente
              </p>
              <p className="font-display font-extrabold text-3xl tracking-widest text-[#F7F5EF] tabular-nums mt-1">
                {celebration.pickupCode}
              </p>
            </div>
          ) : null}

          {celebration.receiptCode ? (
            <div className="mt-4 w-full bg-[#08502B] border border-[#F7F5EF]/20 rounded-2xl p-3.5 flex items-center justify-between gap-2 text-left">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-[#FFC531]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Comprovativo verificável
                </p>
                <p className="font-mono font-extrabold text-sm tracking-wider text-[#F7F5EF] mt-0.5">
                  {celebration.receiptCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const origin =
                    typeof window !== 'undefined'
                      ? window.location.origin
                      : 'https://kaiu-seven.vercel.app';
                  const verifyUrl = `${origin}/?verify=${encodeURIComponent(celebration.receiptCode || '')}`;
                  try {
                    navigator.clipboard?.writeText(verifyUrl);
                  } catch {
                    // ignore
                  }
                  setCopiedReceipt(true);
                  window.setTimeout(() => setCopiedReceipt(false), 2000);
                }}
                className="px-3 py-2 rounded-full bg-[#FFC531] text-[#131711] text-[11px] font-display font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copiedReceipt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedReceipt ? 'Link copiado' : 'Copiar link'}</span>
              </button>
            </div>
          ) : null}

          {/* Simulated voice confirmation banner */}
          <button
            type="button"
            onClick={replayVoice}
            className="mt-6 w-full rounded-2xl bg-[#08502B] border border-[#F7F5EF]/15 px-4 py-3.5 flex items-center gap-3 text-left cursor-pointer active:scale-[0.99] transition-transform"
          >
            <div className="w-11 h-11 rounded-xl bg-[#FFC531] text-[#131711] flex items-center justify-center shrink-0">
              <Volume2 className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-[#FFC531]">
                  {isSpeaking ? 'A ler comprovativo...' : 'Ouvir comprovativo'}
                </span>
                <span className="flex items-center gap-0.5 h-4" aria-hidden="true">
                  {[0, 1, 2, 3].map((b) => (
                    <span
                      key={b}
                      className={`w-1 rounded-full bg-[#FFC531] ${
                        isSpeaking ? 'h-4 animate-voice-bar' : 'h-1.5 opacity-60'
                      }`}
                      style={isSpeaking ? { animationDelay: `${b * 110}ms` } : undefined}
                    />
                  ))}
                </span>
              </div>
              <p className="text-sm text-[#F7F5EF] leading-snug mt-0.5">
                “{celebration.voiceText}”
              </p>
            </div>
          </button>
        </div>

        {/* Bottom primary button */}
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[58px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-lg shadow-lg cursor-pointer"
        >
          Voltar ao Início
        </button>
      </div>
    </div>
  );
};

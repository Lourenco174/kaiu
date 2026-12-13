import React, { useState } from 'react';
import { Delete, Loader2, Lock } from 'lucide-react';
import { ActionResult } from '../types/kaiu';
import { MulembaPatternBg } from '../components/AngolaVisuals';
import { KaiuLogo } from '../components/KaiuLogo';

interface PinLockScreenProps {
  userName: string;
  userPhone: string;
  onUnlockWithPin: (pin: string) => Promise<ActionResult>;
  onSwitchAccount: () => void;
}

const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  userName,
  userPhone,
  onUnlockWithPin,
  onSwitchAccount,
}) => {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const firstName = userName.trim().split(' ')[0] || 'Cliente';

  const handleKey = async (k: string) => {
    if (busy) return;
    setError('');
    if (k === 'back') {
      setPin((prev) => prev.slice(0, -1));
      return;
    }
    if (pin.length >= 4) return;
    const next = pin + k;
    setPin(next);

    if (next.length === 4) {
      setBusy(true);
      try {
        const res = await onUnlockWithPin(next);
        if (!res.ok) {
          setError(res.message || 'PIN errado. Tenta outra vez.');
          setPin('');
        }
      } finally {
        setBusy(false);
      }
    }
  };

  return (
    <div className="min-h-full bg-[#F7F5EF] flex flex-col">
      {/* Option 2 Split Hero Header */}
      <div className="relative bg-[#0B6B3A] text-[#F7F5EF] px-6 pt-10 pb-12 text-center overflow-hidden">
        <MulembaPatternBg />
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-16 h-16 rounded-[20px] bg-[#F7F5EF] p-1.5 shadow-sm flex items-center justify-center mb-3.5">
            <KaiuLogo variant="icon" size={52} />
          </div>
          <h1 className="font-display font-extrabold text-2xl text-[#F7F5EF] leading-tight">
            Olá, {firstName}
          </h1>
          <span className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#08502B] border border-[#F7F5EF]/15 text-xs font-bold text-[#FFC531] tabular-nums">
            <Lock className="w-3.5 h-3.5" />
            <span>{userPhone}</span>
          </span>
        </div>
      </div>

      {/* Rising curved warm sand sheet */}
      <div className="relative z-10 -mt-6 flex-1 rounded-t-[30px] bg-[#F7F5EF] px-6 pt-6 pb-6 flex flex-col justify-between">
        <div>
          <p className="font-display font-extrabold text-lg text-[#131711] text-center">
            {busy ? 'A confirmar o teu PIN...' : 'Escreve o teu PIN para entrar'}
          </p>

          <div className="flex items-center justify-center gap-4 mt-5 mb-2">
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < pin.length;
              return (
                <div
                  key={idx}
                  className={`w-13 h-13 rounded-2xl border-2 flex items-center justify-center transition-all ${
                    error
                      ? 'border-[#C83E2B] bg-[#FDECE9]'
                      : filled
                        ? 'border-[#0B6B3A] bg-[#0B6B3A]'
                        : 'border-[#D4CEBE] bg-[#FFFFFF]'
                  }`}
                >
                  {busy && idx === 3 ? (
                    <Loader2 className="w-5 h-5 text-[#FFC531] animate-spin" />
                  ) : filled ? (
                    <span className="w-3.5 h-3.5 rounded-full bg-[#FFC531]" />
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="min-h-[26px] flex items-center justify-center">
            {error ? (
              <p className="text-xs font-semibold text-[#C83E2B] text-center">{error}</p>
            ) : (
              <p className="text-xs text-[#5A6056] text-center">
                A tua conta fica protegida sempre que sais da app
              </p>
            )}
          </div>
        </div>

        {/* Big clean keypad */}
        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-3 gap-2.5">
            {PAD_KEYS.map((key, idx) => {
              if (key === '') return <div key={`sp-${idx}`} />;
              if (key === 'back') {
                return (
                  <button
                    key="back"
                    type="button"
                    disabled={busy}
                    onClick={() => void handleKey('back')}
                    aria-label="Apagar número"
                    className="min-h-[58px] rounded-2xl bg-[#EAE5D9] active:bg-[#DDD6C6] flex items-center justify-center text-[#131711] cursor-pointer disabled:opacity-50"
                  >
                    <Delete className="w-6 h-6" />
                  </button>
                );
              }
              return (
                <button
                  key={key}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleKey(key)}
                  className="min-h-[58px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] active:bg-[#E6F2EB] font-display font-extrabold text-2xl text-[#131711] cursor-pointer disabled:opacity-50"
                >
                  {key}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onSwitchAccount}
            className="w-full py-2 text-xs font-bold text-[#0B6B3A] underline underline-offset-4 cursor-pointer"
          >
            Trocar de número / Usar outra conta
          </button>
        </div>
      </div>
    </div>
  );
};

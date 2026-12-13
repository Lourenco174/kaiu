import React, { useState, useEffect } from 'react';
import { Delete, ShieldCheck, X, Loader2 } from 'lucide-react';

interface PinModalProps {
  open: boolean;
  title: string;
  summaryLine: string;
  amountLabel: string;
  onSubmitPin: (pin: string) => Promise<{ ok: boolean; message?: string }>;
  onCancel: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

export const PinModal: React.FC<PinModalProps> = ({
  open,
  title,
  summaryLine,
  amountLabel,
  onSubmitPin,
  onCancel,
}) => {
  const [digits, setDigits] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setDigits('');
      setErrorMsg('');
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleDigit = async (d: string) => {
    if (submitting || digits.length >= 4) return;
    setErrorMsg('');
    const next = digits + d;
    setDigits(next);

    if (next.length === 4) {
      setSubmitting(true);
      try {
        const res = await onSubmitPin(next);
        if (!res.ok) {
          setErrorMsg(res.message || 'PIN errado. Tenta outra vez.');
          setDigits('');
        }
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handleBack = () => {
    if (submitting) return;
    setErrorMsg('');
    setDigits((prev) => prev.slice(0, -1));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#131711]/60 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirmar com PIN"
    >
      <div className="w-full max-w-[420px] bg-[#F7F5EF] rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 shadow-2xl animate-sheet-up">
        <div className="flex items-center justify-between mb-3">
          <div className="inline-flex items-center gap-2 text-[#0B6B3A] font-semibold text-sm">
            <ShieldCheck className="w-5 h-5" />
            <span>{title}</span>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Fechar"
            className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center text-[#131711] cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E5DFD2] rounded-2xl p-4 mb-5 text-center">
          <p className="text-sm text-[#5A6056] font-medium">{summaryLine}</p>
          <p className="font-display font-extrabold text-2xl text-[#131711] tabular-nums mt-0.5">
            {amountLabel}
          </p>
        </div>

        <p className="text-center text-sm font-semibold text-[#131711] mb-3">
          {submitting ? 'A confirmar com segurança...' : 'Escreve o teu PIN de 4 números'}
        </p>

        <div className="flex items-center justify-center gap-4 mb-2">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <div
                key={idx}
                className={`w-12 h-12 rounded-2xl border-2 flex items-center justify-center transition-all ${
                  errorMsg
                    ? 'border-[#C83E2B] bg-[#FDECE9]'
                    : filled
                      ? 'border-[#0B6B3A] bg-[#0B6B3A]'
                      : 'border-[#D4CEBE] bg-[#FFFFFF]'
                }`}
              >
                {submitting && idx === 3 ? (
                  <Loader2 className="w-5 h-5 text-[#FFC531] animate-spin" />
                ) : filled ? (
                  <span className="w-3.5 h-3.5 rounded-full bg-[#FFC531]" />
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="min-h-[28px] flex items-center justify-center mb-3">
          {errorMsg ? (
            <p className="text-xs font-semibold text-[#C83E2B] text-center">{errorMsg}</p>
          ) : (
            <p className="text-xs text-[#5A6056] text-center">
              O teu PIN protege cada operação na KAIU
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {KEYS.map((key, i) => {
            if (key === '') return <div key={`empty-${i}`} />;
            if (key === 'back') {
              return (
                <button
                  key="back"
                  type="button"
                  disabled={submitting}
                  onClick={handleBack}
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
                disabled={submitting}
                onClick={() => void handleDigit(key)}
                className="min-h-[58px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] active:bg-[#E6F2EB] font-display font-extrabold text-2xl text-[#131711] cursor-pointer shadow-xs disabled:opacity-50"
              >
                {key}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

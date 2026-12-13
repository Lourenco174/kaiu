import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  ShieldAlert,
  Search,
  Loader2,
  WifiOff,
  Volume2,
} from 'lucide-react';
import { VerifiedReceipt } from '../types/kaiu';
import { VerifyReceiptResponse } from '../services/api';
import { formatKz, formatKzNumber, formatTimeLabel } from '../utils/format';
import { speakKaiuConfirmation } from '../utils/audio';

interface VerifyReceiptScreenProps {
  initialCode?: string;
  onBack: () => void;
  onVerify: (code: string) => Promise<VerifyReceiptResponse>;
}

const TYPE_LABELS: Record<string, string> = {
  send: 'Transferência KAIU',
  receive: 'Recebimento KAIU',
  pay_merchant: 'Pagamento a comerciante',
  agent_deposit: 'Depósito em agente',
  agent_withdraw: 'Levantamento em agente',
  kixikila: 'Contribuição Kixikila',
};

export const VerifyReceiptScreen: React.FC<VerifyReceiptScreenProps> = ({
  initialCode = '',
  onBack,
  onVerify,
}) => {
  const [codeInput, setCodeInput] = useState(initialCode.toUpperCase());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [receipt, setReceipt] = useState<VerifiedReceipt | null>(null);
  const [invalidReason, setInvalidReason] = useState('');

  const runVerify = useCallback(
    async (rawCode: string) => {
      const cleaned = rawCode.trim().toUpperCase();
      if (!cleaned) {
        setError('Escreve o código do comprovativo (ex: KAIU-7X9K-2M4P).');
        return;
      }
      setBusy(true);
      setError('');
      setInvalidReason('');
      try {
        const res = await onVerify(cleaned);
        if (!res.ok) {
          setStatus('idle');
          setReceipt(null);
          setError(res.message || 'Não foi possível verificar agora.');
          return;
        }
        if (res.valid && res.receipt) {
          setStatus('valid');
          setReceipt(res.receipt);
        } else {
          setStatus('invalid');
          setReceipt(null);
          setInvalidReason(
            res.message || 'Código não encontrado. Cuidado com comprovativos falsos.'
          );
        }
      } catch {
        setError('Sem ligação à internet para verificar este comprovativo.');
      } finally {
        setBusy(false);
      }
    },
    [onVerify]
  );

  useEffect(() => {
    if (initialCode) {
      setCodeInput(initialCode.toUpperCase());
      void runVerify(initialCode);
    }
  }, [initialCode, runVerify]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runVerify(codeInput);
  };

  const handleSpeakVerified = () => {
    if (!receipt) return;
    speakKaiuConfirmation(
      `Comprovativo KAIU autêntico e confirmado! Valor de ${formatKzNumber(receipt.amountKz)} Kwanzas para ${receipt.recipientMasked}.`
    );
  };

  return (
    <div className="px-4 pt-4 pb-8 space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="w-11 h-11 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="font-display font-extrabold text-xl text-[#131711]">
            Verificar comprovativo
          </h1>
          <p className="text-xs text-[#5A6056]">
            Protecção anti-burla para comerciantes e clientes
          </p>
        </div>
      </div>

      {/* Input form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-3"
      >
        <label htmlFor="verify-code" className="block text-xs font-bold text-[#131711]">
          Código oficial KAIU
        </label>
        <input
          id="verify-code"
          type="text"
          value={codeInput}
          onChange={(e) => {
            setError('');
            setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14));
          }}
          placeholder="KAIU-XXXX-XXXX"
          className="w-full min-h-[56px] rounded-2xl bg-[#F7F5EF] border-2 border-[#0B6B3A] px-4 font-mono text-lg font-extrabold tracking-widest text-center text-[#131711] uppercase outline-none"
        />

        {error ? (
          <p className="text-xs font-semibold text-[#C83E2B]">{error}</p>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[56px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {busy ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>A consultar registo KAIU...</span>
            </>
          ) : (
            <>
              <Search className="w-5 h-5" />
              <span>Verificar autenticidade</span>
            </>
          )}
        </button>
      </form>

      {/* Valid official receipt */}
      {status === 'valid' && receipt ? (
        <section className="rounded-[28px] bg-[#0B6B3A] text-[#F7F5EF] p-5 space-y-4 shadow-md">
          <div className="flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#FFC531] text-[#131711] flex items-center justify-center mb-3">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#08502B] text-[#FFC531] text-xs font-extrabold tracking-wide uppercase">
              Comprovativo Autêntico • {receipt.status}
            </span>
            <p className="font-display font-extrabold text-4xl text-[#F7F5EF] tabular-nums mt-3">
              {formatKz(receipt.amountKz)}
            </p>
            <p className="text-xs font-mono font-bold text-[#FFC531] mt-1">
              {receipt.code}
            </p>
            {receipt.isOffline ? (
              <span className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#08502B] text-[#F7F5EF]/90 text-[11px] font-bold">
                <WifiOff className="w-3 h-3 text-[#FFC531]" />
                Operação feita via Offline / *404#
              </span>
            ) : null}
          </div>

          <div className="rounded-2xl bg-[#08502B] border border-[#F7F5EF]/15 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#F7F5EF]/70">Operação</span>
              <span className="font-bold text-[#F7F5EF]">
                {TYPE_LABELS[receipt.type] || 'Operação KAIU'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-[#F7F5EF]/10 pt-2.5">
              <span className="text-[#F7F5EF]/70">De</span>
              <span className="font-bold text-[#F7F5EF]">{receipt.senderMasked}</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-[#F7F5EF]/10 pt-2.5">
              <span className="text-[#F7F5EF]/70">Para</span>
              <span className="font-bold text-[#FFC531]">{receipt.recipientMasked}</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-[#F7F5EF]/10 pt-2.5">
              <span className="text-[#F7F5EF]/70">Taxa</span>
              <span className="font-bold text-[#F7F5EF]">
                {receipt.feeKz > 0 ? formatKz(receipt.feeKz) : '0 Kz'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-[#F7F5EF]/10 pt-2.5">
              <span className="text-[#F7F5EF]/70">Data e hora</span>
              <span className="font-bold text-[#F7F5EF]">
                {formatTimeLabel(receipt.createdAt)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSpeakVerified}
            className="w-full min-h-[52px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>Ouvir confirmação por voz</span>
          </button>
        </section>
      ) : null}

      {/* Invalid / potential scam warning */}
      {status === 'invalid' ? (
        <section className="rounded-[26px] bg-[#FDECE9] border-2 border-[#C83E2B] p-5 text-center space-y-2.5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#C83E2B] text-[#F7F5EF] flex items-center justify-center">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="font-display font-extrabold text-lg text-[#C83E2B]">
            Comprovativo não encontrado
          </h2>
          <p className="text-xs font-semibold text-[#131711] leading-relaxed">
            {invalidReason}
          </p>
          <p className="text-xs text-[#5A6056] leading-relaxed">
            Nunca entregues mercadoria apenas com uma captura de ecrã. Confirma sempre o código{' '}
            <strong>KAIU-XXXX-XXXX</strong> aqui ou no teu saldo.
          </p>
        </section>
      ) : null}

      {/* Helper note */}
      {status === 'idle' ? (
        <div className="rounded-2xl bg-[#E6F2EB] border border-[#0B6B3A]/20 p-4 text-xs text-[#131711] leading-relaxed">
          <p className="font-bold text-[#0B6B3A] mb-1">Como evitar burlas na praça:</p>
          <p>
            Cada pagamento KAIU gera um código único <strong>KAIU-XXXX-XXXX</strong>. Podes digitar o código acima ou abrir o link de verificação para confirmar na hora o valor exacto directamente na KAIU.
          </p>
        </div>
      ) : null}
    </div>
  );
};

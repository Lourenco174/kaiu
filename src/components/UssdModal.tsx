import React, { useState, useEffect } from 'react';
import { Signal, WifiOff, X } from 'lucide-react';
import { ActionResult, KaiuState } from '../types/kaiu';
import { VerifyReceiptResponse } from '../services/api';
import { extractLocalDigits, formatKz, normalizeAngolanPhone } from '../utils/format';

interface UssdModalProps {
  open: boolean;
  state: KaiuState;
  onClose: () => void;
  onLookupRecipient: (phone: string) => Promise<{
    ok: boolean;
    registered?: boolean;
    name?: string;
    phone?: string;
    message?: string;
  }>;
  onVerifyReceipt: (code: string) => Promise<VerifyReceiptResponse>;
  onSend: (params: {
    recipientName: string;
    recipientPhone: string;
    amountKz: number;
    pin: string;
    useOfflinePocket?: boolean;
    viaUssd?: boolean;
  }) => Promise<ActionResult>;
  onPayMerchant: (params: {
    merchantName: string;
    location: string;
    amountKz: number;
    pin: string;
    viaUssd?: boolean;
  }) => Promise<ActionResult>;
  onAgentOp: (params: {
    mode: 'deposit' | 'withdraw';
    agentName: string;
    market: string;
    amountKz: number;
    pin: string;
    viaUssd?: boolean;
  }) => Promise<ActionResult>;
  onPayKixikila: (groupId: string, pin: string, viaUssd: boolean) => Promise<ActionResult>;
}

type UssdStep =
  | 'menu'
  | 'balance'
  | 'send_phone'
  | 'send_amount'
  | 'send_pin'
  | 'pay_merchant'
  | 'pay_amount'
  | 'pay_pin'
  | 'agent_mode'
  | 'agent_amount'
  | 'agent_pin'
  | 'kixikila'
  | 'kixikila_pin'
  | 'verify_code'
  | 'result';

export const UssdModal: React.FC<UssdModalProps> = ({
  open,
  state,
  onClose,
  onLookupRecipient,
  onVerifyReceipt,
  onSend,
  onPayMerchant,
  onAgentOp,
  onPayKixikila,
}) => {
  const [step, setStep] = useState<UssdStep>('menu');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [resultText, setResultText] = useState('');

  const [draftPhone, setDraftPhone] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftAmount, setDraftAmount] = useState(0);
  const [draftMerchantIdx, setDraftMerchantIdx] = useState(0);
  const [draftAgentMode, setDraftAgentMode] = useState<'deposit' | 'withdraw'>('withdraw');

  useEffect(() => {
    if (open) {
      setStep('menu');
      setInput('');
      setStatusError('');
      setResultText('');
      setBusy(false);
    }
  }, [open]);

  if (!open) return null;

  const firstGroup = state.groups[0];
  const nextRecipient = firstGroup
    ? firstGroup.members.find((m) => !m.receivedPayout) || firstGroup.members[0]
    : null;
  const quickContacts = state.contacts.slice(0, 3);

  const getScreenContent = (): {
    text: string;
    quickOptions?: Array<{ label: string; value: string }>;
  } => {
    switch (step) {
      case 'menu':
        return {
          text:
            `KAIU *404# — Mandou, KAIU.\n` +
            `Conta: ${state.user.phone}\n\n` +
            `1. Ver Saldo\n` +
            `2. Enviar Dinheiro\n` +
            `3. Pagar Comerciante\n` +
            `4. Agente (Depositar/Levantar)\n` +
            `5. Minha Kixikila\n` +
            `6. Verificar Comprovativo\n` +
            `0. Sair`,
          quickOptions: [
            { label: '1. Saldo', value: '1' },
            { label: '2. Enviar', value: '2' },
            { label: '3. Pagar', value: '3' },
            { label: '4. Agente', value: '4' },
            { label: '5. Kixikila', value: '5' },
            { label: '6. Verificar', value: '6' },
          ],
        };
      case 'balance':
        return {
          text:
            `KAIU *404# — O teu saldo:\n\n` +
            `Saldo Principal: ${formatKz(state.user.balanceKz)}\n` +
            `Bolso Offline: ${formatKz(state.user.offlineBalanceKz)}\n\n` +
            `0. Voltar ao menu`,
          quickOptions: [{ label: '0. Menu', value: '0' }],
        };
      case 'send_phone':
        return {
          text:
            `KAIU *404# — Enviar Dinheiro\n` +
            `Escreve os 9 dígitos do número:\n` +
            (quickContacts.length > 0
              ? `\nOu escolhe:\n` +
                quickContacts
                  .map((c, idx) => `${idx + 1}. ${c.name} (${extractLocalDigits(c.phone)})`)
                  .join('\n')
              : '') +
            `\n0. Voltar`,
          quickOptions: [
            ...quickContacts.map((c, idx) => ({
              label: `${idx + 1}. ${c.name.split(' ')[0]}`,
              value: String(idx + 1),
            })),
            { label: '0. Voltar', value: '0' },
          ],
        };
      case 'send_amount':
        return {
          text:
            `KAIU *404# — Enviar para:\n` +
            `${draftName} (${draftPhone})\n\n` +
            `Escreve o valor em Kz (ex: 2000)\n` +
            `Saldo Principal: ${formatKz(state.user.balanceKz)}\n` +
            `Bolso Offline: ${formatKz(state.user.offlineBalanceKz)}\n` +
            `0. Voltar`,
          quickOptions: [
            { label: '1000 Kz', value: '1000' },
            { label: '2000 Kz', value: '2000' },
            { label: '5000 Kz', value: '5000' },
            { label: '0. Voltar', value: '0' },
          ],
        };
      case 'send_pin':
        return {
          text:
            `KAIU *404# — CONFIRMA O NOME:\n` +
            `Destinatário: ${draftName}\n` +
            `Número: ${draftPhone}\n` +
            `Valor: ${formatKz(draftAmount)} (Taxa 0 Kz)\n\n` +
            `Escreve o teu PIN de 4 números:`,
          quickOptions: [{ label: '0. Cancelar', value: '0' }],
        };
      case 'pay_merchant':
        return {
          text:
            `KAIU *404# — Pagar Comerciante\n` +
            `Escolhe a banca:\n\n` +
            state.merchants
              .map((m, idx) => `${idx + 1}. ${m.name} (${m.location})`)
              .join('\n') +
            `\n0. Voltar`,
          quickOptions: [
            ...state.merchants.map((m, idx) => ({
              label: `${idx + 1}. ${m.name.split(' ')[0]}`,
              value: String(idx + 1),
            })),
            { label: '0. Voltar', value: '0' },
          ],
        };
      case 'pay_amount': {
        const m = state.merchants[draftMerchantIdx];
        return {
          text:
            `KAIU *404# — Pagar em:\n` +
            `${m.name}\n\n` +
            `Escreve o valor em Kz:\n` +
            `0. Voltar`,
          quickOptions: [
            { label: `${m.suggestedAmountKz} Kz`, value: String(m.suggestedAmountKz) },
            { label: '2000 Kz', value: '2000' },
            { label: '0. Voltar', value: '0' },
          ],
        };
      }
      case 'pay_pin': {
        const m = state.merchants[draftMerchantIdx];
        return {
          text:
            `KAIU *404# — Confirmar pagamento:\n` +
            `Comerciante: ${m.name}\n` +
            `Valor: ${formatKz(draftAmount)}\n\n` +
            `Escreve o teu PIN de 4 números:`,
          quickOptions: [{ label: '0. Cancelar', value: '0' }],
        };
      }
      case 'agent_mode':
        return {
          text:
            `KAIU *404# — Agente Tia Rosa (Congolenses)\n\n` +
            `1. Depositar dinheiro vivo\n` +
            `2. Levantar dinheiro vivo (gerar código)\n` +
            `0. Voltar`,
          quickOptions: [
            { label: '1. Depositar', value: '1' },
            { label: '2. Levantar', value: '2' },
            { label: '0. Voltar', value: '0' },
          ],
        };
      case 'agent_amount':
        return {
          text:
            `KAIU *404# — ${draftAgentMode === 'deposit' ? 'Depositar' : 'Levantar'}\n` +
            `Agente Tia Rosa (Congolenses)\n\n` +
            `Escreve o valor em Kz (ex: 5000):\n` +
            `0. Voltar`,
          quickOptions: [
            { label: '5000 Kz', value: '5000' },
            { label: '10000 Kz', value: '10000' },
            { label: '0. Voltar', value: '0' },
          ],
        };
      case 'agent_pin':
        return {
          text:
            `KAIU *404# — Confirmar no Agente:\n` +
            `${draftAgentMode === 'deposit' ? 'Depósito' : 'Levantamento'} de ${formatKz(draftAmount)}\n` +
            `Local: Mercado dos Congolenses\n\n` +
            `Escreve o teu PIN de 4 números:`,
          quickOptions: [{ label: '0. Cancelar', value: '0' }],
        };
      case 'kixikila':
        return {
          text: firstGroup
            ? `KAIU *404# — ${firstGroup.name}\n` +
              `Ronda ${firstGroup.currentRound} • Cota: ${formatKz(firstGroup.contributionKz)}\n` +
              `Próximo a receber: ${nextRecipient?.name || '-'}\n\n` +
              `1. Pagar a minha cota (${formatKz(firstGroup.contributionKz)})\n` +
              `0. Voltar`
            : `Ainda não estás numa Kixikila.\nCria ou entra com código na aba Grupos.\n\n0. Voltar`,
          quickOptions: firstGroup
            ? [
                { label: '1. Pagar cota', value: '1' },
                { label: '0. Voltar', value: '0' },
              ]
            : [{ label: '0. Voltar', value: '0' }],
        };
      case 'kixikila_pin':
        return {
          text:
            `KAIU *404# — Confirmar Kixikila\n` +
            `${firstGroup?.name}\n` +
            `Valor: ${formatKz(firstGroup?.contributionKz || 0)}\n\n` +
            `Escreve o teu PIN de 4 números:`,
          quickOptions: [{ label: '0. Cancelar', value: '0' }],
        };
      case 'verify_code':
        return {
          text:
            `KAIU *404# — Verificar Comprovativo\n` +
            `Escreve o código anti-burla:\n` +
            `Ex: KAIU-XXXX-XXXX\n\n` +
            `0. Voltar`,
          quickOptions: [{ label: '0. Voltar', value: '0' }],
        };
      case 'result':
        return {
          text: `${resultText}\n\n0. Voltar ao menu *404#`,
          quickOptions: [{ label: '0. Menu *404#', value: '0' }],
        };
    }
  };

  const handleSubmitValue = async (rawVal: string) => {
    if (busy) return;
    const val = rawVal.trim();
    setStatusError('');
    setInput('');

    if (step === 'menu') {
      if (val === '1') setStep('balance');
      else if (val === '2') setStep('send_phone');
      else if (val === '3') setStep('pay_merchant');
      else if (val === '4') setStep('agent_mode');
      else if (val === '5') setStep('kixikila');
      else if (val === '6') setStep('verify_code');
      else if (val === '0') onClose();
      else setStatusError('Opção inválida. Escolhe de 0 a 6.');
      return;
    }

    if (val === '0') {
      setStep('menu');
      return;
    }

    if (step === 'balance' || step === 'result') {
      setStep('menu');
      return;
    }

    if (step === 'send_phone') {
      const idx = Number(val) - 1;
      if (val.length === 1 && idx >= 0 && idx < quickContacts.length) {
        const c = quickContacts[idx];
        setDraftName(c.name);
        setDraftPhone(c.phone);
        setStep('send_amount');
        return;
      }
      const digits = extractLocalDigits(val);
      if (digits.length !== 9) {
        setStatusError('Escreve um número com 9 dígitos ou escolhe uma opção.');
        return;
      }
      setBusy(true);
      try {
        const lookup = await onLookupRecipient(digits);
        if (!lookup.ok) {
          setStatusError(lookup.message || 'Número inválido.');
          return;
        }
        setDraftPhone(lookup.phone || normalizeAngolanPhone(digits));
        setDraftName(lookup.name || normalizeAngolanPhone(digits));
        setStep('send_amount');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step === 'send_amount') {
      const amount = Number(val.replace(/\D/g, '')) || 0;
      if (amount < 10) {
        setStatusError('Escreve um valor a partir de 10 Kz.');
        return;
      }
      setDraftAmount(amount);
      setStep('send_pin');
      return;
    }

    if (step === 'send_pin') {
      if (!/^\d{4}$/.test(val)) {
        setStatusError('Escreve o teu PIN de 4 números.');
        return;
      }
      setBusy(true);
      try {
        const useOffline = state.user.offlineBalanceKz >= draftAmount;
        const res = await onSend({
          recipientName: draftName,
          recipientPhone: draftPhone,
          amountKz: draftAmount,
          pin: val,
          useOfflinePocket: useOffline,
          viaUssd: true,
        });
        if (!res.ok) {
          setStatusError(res.message || 'Não foi possível enviar.');
          return;
        }
        setResultText(
          `KAIU! Enviado via *404#:\n${formatKz(draftAmount)} para ${res.recipientName || draftName}.` +
            (res.receiptCode ? `\nComprovativo: ${res.receiptCode}` : '') +
            `\nRegistado no histórico com selo Offline.`
        );
        setStep('result');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step === 'pay_merchant') {
      const idx = Number(val) - 1;
      if (idx < 0 || idx >= state.merchants.length) {
        setStatusError(`Escolhe de 1 a ${state.merchants.length}.`);
        return;
      }
      setDraftMerchantIdx(idx);
      setStep('pay_amount');
      return;
    }

    if (step === 'pay_amount') {
      const amount = Number(val.replace(/\D/g, '')) || 0;
      if (amount < 10) {
        setStatusError('Escreve um valor a partir de 10 Kz.');
        return;
      }
      setDraftAmount(amount);
      setStep('pay_pin');
      return;
    }

    if (step === 'pay_pin') {
      if (!/^\d{4}$/.test(val)) {
        setStatusError('Escreve o teu PIN de 4 números.');
        return;
      }
      setBusy(true);
      try {
        const m = state.merchants[draftMerchantIdx];
        const res = await onPayMerchant({
          merchantName: m.name,
          location: m.location,
          amountKz: draftAmount,
          pin: val,
          viaUssd: true,
        });
        if (!res.ok) {
          setStatusError(res.message || 'Pagamento não concluído.');
          return;
        }
        setResultText(
          `KAIU! Pago via *404#:\n${formatKz(draftAmount)} em ${m.name}.` +
            (res.receiptCode ? `\nComprovativo: ${res.receiptCode}` : '') +
            `\nMarcado como Offline no histórico.`
        );
        setStep('result');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step === 'agent_mode') {
      if (val === '1') {
        setDraftAgentMode('deposit');
        setStep('agent_amount');
      } else if (val === '2') {
        setDraftAgentMode('withdraw');
        setStep('agent_amount');
      } else {
        setStatusError('Escolhe 1 (Depositar) ou 2 (Levantar).');
      }
      return;
    }

    if (step === 'agent_amount') {
      const amount = Number(val.replace(/\D/g, '')) || 0;
      if (amount < 200) {
        setStatusError('O mínimo nos agentes é 200 Kz.');
        return;
      }
      setDraftAmount(amount);
      setStep('agent_pin');
      return;
    }

    if (step === 'agent_pin') {
      if (!/^\d{4}$/.test(val)) {
        setStatusError('Escreve o teu PIN de 4 números.');
        return;
      }
      setBusy(true);
      try {
        const res = await onAgentOp({
          mode: draftAgentMode,
          agentName: 'Agente Tia Rosa',
          market: 'Mercado dos Congolenses',
          amountKz: draftAmount,
          pin: val,
          viaUssd: true,
        });
        if (!res.ok) {
          setStatusError(res.message || 'Operação não concluída.');
          return;
        }
        setResultText(
          draftAgentMode === 'deposit'
            ? `KAIU! Depósito confirmado:\n+${formatKz(draftAmount)} na tua conta.`
            : `KAIU! Código para levantar ${formatKz(draftAmount)}:\nCÓDIGO: ${res.pickupCode}\nMostra ao Agente Tia Rosa.`
        );
        setStep('result');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step === 'kixikila') {
      if (val === '1' && firstGroup) {
        setStep('kixikila_pin');
      } else {
        setStatusError('Escolhe 1 para pagar ou 0 para voltar.');
      }
      return;
    }

    if (step === 'kixikila_pin') {
      if (!/^\d{4}$/.test(val) || !firstGroup) {
        setStatusError('Escreve o teu PIN de 4 números.');
        return;
      }
      setBusy(true);
      try {
        const res = await onPayKixikila(firstGroup.id, val, true);
        if (!res.ok) {
          setStatusError(res.message || 'Não foi possível pagar a cota.');
          return;
        }
        setResultText(
          `KAIU! Cota paga via *404#:\n${formatKz(firstGroup.contributionKz)} em ${firstGroup.name}.` +
            (res.receiptCode ? `\nComprovativo: ${res.receiptCode}` : '')
        );
        setStep('result');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step === 'verify_code') {
      setBusy(true);
      try {
        const res = await onVerifyReceipt(val.toUpperCase());
        if (!res.ok) {
          setStatusError(res.message || 'Erro ao verificar agora.');
          return;
        }
        if (res.valid && res.receipt) {
          setResultText(
            `AUTÊNTICO (CONFIRMADO)\n` +
              `Código: ${res.receipt.code}\n` +
              `Valor: ${formatKz(res.receipt.amountKz)}\n` +
              `De: ${res.receipt.senderMasked}\n` +
              `Para: ${res.receipt.recipientMasked}`
          );
        } else {
          setResultText(
            `AVISO ANTI-BURLA!\n` +
              `Código não encontrado na KAIU.\n` +
              `Não entregues mercadoria sem confirmar.`
          );
        }
        setStep('result');
      } finally {
        setBusy(false);
      }
    }
  };

  const screen = getScreenContent();
  const isPinStep =
    step === 'send_pin' ||
    step === 'pay_pin' ||
    step === 'agent_pin' ||
    step === 'kixikila_pin';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#131711]/90 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Menu USSD *404#"
    >
      <div className="w-full max-w-[390px] rounded-[28px] bg-[#1C211B] border border-[#3B4239] text-[#F7F5EF] shadow-2xl overflow-hidden animate-sheet-up">
        <div className="px-4 py-3 bg-[#131711] border-b border-[#2F352E] flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-[#FFC531] font-mono font-bold">
            <Signal className="w-4 h-4" />
            <span>UNITEL / AFRICELL • *404#</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2F352E] text-[#F7F5EF]/80 text-[11px] font-mono">
              <WifiOff className="w-3 h-3 text-[#FFC531]" />
              0 MB
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar menu USSD"
              className="w-8 h-8 rounded-full bg-[#2F352E] flex items-center justify-center text-[#F7F5EF] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <pre className="whitespace-pre-wrap font-mono text-sm leading-relaxed text-[#F7F5EF] bg-[#131711] rounded-2xl p-4 border border-[#2F352E] min-h-[190px]">
            {busy ? 'A comunicar com a KAIU (*404#)...' : screen.text}
          </pre>

          {statusError ? (
            <p className="text-xs font-semibold text-[#FFC531] font-mono">{statusError}</p>
          ) : null}

          {screen.quickOptions && screen.quickOptions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {screen.quickOptions.map((opt) => (
                <button
                  key={`${opt.label}-${opt.value}`}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSubmitValue(opt.value)}
                  className="px-3 py-2 rounded-xl bg-[#2B332A] hover:bg-[#384336] border border-[#455043] text-xs font-mono font-bold text-[#FFC531] cursor-pointer disabled:opacity-50"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmitValue(input);
            }}
            className="space-y-3"
          >
            <input
              type={isPinStep ? 'password' : 'text'}
              inputMode={step === 'verify_code' ? 'text' : 'numeric'}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isPinStep
                  ? 'Escreve o teu PIN (4 dígitos)...'
                  : step === 'verify_code'
                    ? 'Ex: KAIU-XXXX-XXXX'
                    : 'Escreve o número da opção...'
              }
              className="w-full min-h-[50px] rounded-xl bg-[#131711] border-2 border-[#0B6B3A] focus:border-[#FFC531] px-4 font-mono text-base text-[#F7F5EF] outline-none"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[52px] rounded-xl bg-[#2F352E] text-[#F7F5EF] font-bold text-sm cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[52px] rounded-xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-sm cursor-pointer disabled:opacity-50"
              >
                Enviar
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

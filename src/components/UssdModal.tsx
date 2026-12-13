import React, { useState, useEffect } from 'react';
import { Signal, WifiOff, X } from 'lucide-react';
import { KaiuState } from '../types/kaiu';
import { resolveRecipientName } from '../data/seed';
import { extractLocalDigits, formatKz, normalizeAngolanPhone } from '../utils/format';

interface UssdModalProps {
  open: boolean;
  state: KaiuState;
  onClose: () => void;
  onSend: (params: {
    recipientName: string;
    recipientPhone: string;
    amountKz: number;
    useOfflinePocket?: boolean;
    viaUssd?: boolean;
  }) => { ok: boolean; message?: string };
  onPayMerchant: (params: {
    merchantName: string;
    location: string;
    amountKz: number;
    viaUssd?: boolean;
  }) => { ok: boolean; message?: string };
  onAgentOp: (params: {
    mode: 'deposit' | 'withdraw';
    agentName: string;
    market: string;
    amountKz: number;
    viaUssd?: boolean;
  }) => { ok: boolean; message?: string; pickupCode?: string };
  onPayKixikila: (groupId: string, viaUssd: boolean) => { ok: boolean; message?: string };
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
  | 'result';

export const UssdModal: React.FC<UssdModalProps> = ({
  open,
  state,
  onClose,
  onSend,
  onPayMerchant,
  onAgentOp,
  onPayKixikila,
}) => {
  const [step, setStep] = useState<UssdStep>('menu');
  const [input, setInput] = useState('');
  const [statusError, setStatusError] = useState('');
  const [resultText, setResultText] = useState('');

  // Draft values inside USSD session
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
    }
  }, [open]);

  if (!open) return null;

  const firstGroup = state.groups[0];
  const nextRecipient = firstGroup
    ? firstGroup.members.find((m) => !m.receivedPayout) || firstGroup.members[0]
    : null;

  const getScreenContent = (): { text: string; quickOptions?: Array<{ label: string; value: string }> } => {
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
            `0. Sair`,
          quickOptions: [
            { label: '1. Saldo', value: '1' },
            { label: '2. Enviar', value: '2' },
            { label: '3. Pagar', value: '3' },
            { label: '4. Agente', value: '4' },
            { label: '5. Kixikila', value: '5' },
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
            `Bolso Offline: ${formatKz(state.user.offlineBalanceKz)}\n\n` +
            `Escreve o número (9 dígitos) ou escolhe:\n` +
            `1. Adão Miguel (923412890)\n` +
            `2. Luísa Manuel (924781305)\n` +
            `3. José Miguel (931550112)\n` +
            `0. Voltar`,
          quickOptions: [
            { label: '1. Adão', value: '1' },
            { label: '2. Luísa', value: '2' },
            { label: '3. José', value: '3' },
            { label: '0. Voltar', value: '0' },
          ],
        };
      case 'send_amount':
        return {
          text:
            `KAIU *404# — Enviar para:\n` +
            `${draftName} (${draftPhone})\n\n` +
            `Escreve o valor em Kz (ex: 2000)\n` +
            `Disponível no Bolso Offline: ${formatKz(state.user.offlineBalanceKz)}\n` +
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
            `Escreve o teu PIN de 4 números (demo: ${state.user.pin}):`,
          quickOptions: [
            { label: `PIN ${state.user.pin}`, value: state.user.pin },
            { label: '0. Cancelar', value: '0' },
          ],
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
            `Escreve o valor em Kz (sugerido: ${m.suggestedAmountKz}):\n` +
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
            `Escreve o teu PIN (demo: ${state.user.pin}):`,
          quickOptions: [
            { label: `PIN ${state.user.pin}`, value: state.user.pin },
            { label: '0. Cancelar', value: '0' },
          ],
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
            `Escreve o teu PIN (demo: ${state.user.pin}):`,
          quickOptions: [
            { label: `PIN ${state.user.pin}`, value: state.user.pin },
            { label: '0. Cancelar', value: '0' },
          ],
        };
      case 'kixikila':
        return {
          text: firstGroup
            ? `KAIU *404# — ${firstGroup.name}\n` +
              `Ronda ${firstGroup.currentRound} • Cota: ${formatKz(firstGroup.contributionKz)}\n` +
              `Próximo a receber: ${nextRecipient?.name || '-'}\n\n` +
              `1. Pagar a minha cota (${formatKz(firstGroup.contributionKz)})\n` +
              `0. Voltar`
            : `Sem grupos activos.\n0. Voltar`,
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
            `Escreve o teu PIN (demo: ${state.user.pin}):`,
          quickOptions: [
            { label: `PIN ${state.user.pin}`, value: state.user.pin },
            { label: '0. Cancelar', value: '0' },
          ],
        };
      case 'result':
        return {
          text: `${resultText}\n\n0. Voltar ao menu *404#`,
          quickOptions: [{ label: '0. Menu *404#', value: '0' }],
        };
    }
  };

  const handleSubmitValue = (rawVal: string) => {
    const val = rawVal.trim();
    setStatusError('');
    setInput('');

    if (step === 'menu') {
      if (val === '1') setStep('balance');
      else if (val === '2') setStep('send_phone');
      else if (val === '3') setStep('pay_merchant');
      else if (val === '4') setStep('agent_mode');
      else if (val === '5') setStep('kixikila');
      else if (val === '0') onClose();
      else setStatusError('Opção inválida. Escolhe de 0 a 5.');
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
      const quickContacts = state.contacts.filter((c) => !c.isSelf);
      if (val === '1' || val === '2' || val === '3') {
        const c = quickContacts[Number(val) - 1];
        if (c) {
          setDraftName(c.name);
          setDraftPhone(c.phone);
          setStep('send_amount');
          return;
        }
      }
      const digits = extractLocalDigits(val);
      if (digits.length < 9) {
        setStatusError('Escreve 1, 2, 3 ou um número com 9 dígitos.');
        return;
      }
      setDraftPhone(normalizeAngolanPhone(digits));
      setDraftName(resolveRecipientName(digits));
      setStep('send_amount');
      return;
    }

    if (step === 'send_amount') {
      const amount = Number(val.replace(/\D/g, '')) || 0;
      if (amount < 100) {
        setStatusError('Escreve um valor a partir de 100 Kz.');
        return;
      }
      setDraftAmount(amount);
      setStep('send_pin');
      return;
    }

    if (step === 'send_pin') {
      if (val !== state.user.pin) {
        setStatusError(`PIN errado. Tenta outra vez (demo: ${state.user.pin}).`);
        return;
      }
      const res = onSend({
        recipientName: draftName,
        recipientPhone: draftPhone,
        amountKz: draftAmount,
        useOfflinePocket: true,
        viaUssd: true,
      });
      setResultText(
        res.ok
          ? `KAIU! Enviado sem internet:\n${formatKz(draftAmount)} para ${draftName}.\nRegistado no histórico com selo Offline.`
          : `Aviso: ${res.message}`
      );
      setStep('result');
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
      if (amount < 50) {
        setStatusError('Escreve um valor válido em Kz.');
        return;
      }
      setDraftAmount(amount);
      setStep('pay_pin');
      return;
    }

    if (step === 'pay_pin') {
      if (val !== state.user.pin) {
        setStatusError(`PIN errado (demo: ${state.user.pin}).`);
        return;
      }
      const m = state.merchants[draftMerchantIdx];
      const res = onPayMerchant({
        merchantName: m.name,
        location: m.location,
        amountKz: draftAmount,
        viaUssd: true,
      });
      setResultText(
        res.ok
          ? `KAIU! Pago via *404#:\n${formatKz(draftAmount)} em ${m.name}.\nMarcado como Offline no histórico.`
          : `Aviso: ${res.message}`
      );
      setStep('result');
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
      if (amount < 500) {
        setStatusError('O mínimo nos agentes é 500 Kz.');
        return;
      }
      setDraftAmount(amount);
      setStep('agent_pin');
      return;
    }

    if (step === 'agent_pin') {
      if (val !== state.user.pin) {
        setStatusError(`PIN errado (demo: ${state.user.pin}).`);
        return;
      }
      const res = onAgentOp({
        mode: draftAgentMode,
        agentName: 'Agente Tia Rosa',
        market: 'Mercado dos Congolenses',
        amountKz: draftAmount,
        viaUssd: true,
      });
      setResultText(
        res.ok
          ? draftAgentMode === 'deposit'
            ? `KAIU! Depósito confirmado:\n+${formatKz(draftAmount)} na tua conta.`
            : `KAIU! Código para levantar ${formatKz(draftAmount)}:\nCÓDIGO: ${res.pickupCode}\nMostra ao Agente Tia Rosa.`
          : `Aviso: ${res.message}`
      );
      setStep('result');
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
      if (val !== state.user.pin) {
        setStatusError(`PIN errado (demo: ${state.user.pin}).`);
        return;
      }
      if (!firstGroup) return;
      const res = onPayKixikila(firstGroup.id, true);
      setResultText(
        res.ok
          ? `KAIU! Cota paga via *404#:\n${formatKz(firstGroup.contributionKz)} em ${firstGroup.name}.`
          : `Aviso: ${res.message}`
      );
      setStep('result');
    }
  };

  const screen = getScreenContent();

  return (
    <div
      className="fixed inset-0 z-50 bg-[#131711]/90 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Simulador de menu USSD *404#"
    >
      <div className="w-full max-w-[390px] rounded-[28px] bg-[#1C211B] border border-[#3B4239] text-[#F7F5EF] shadow-2xl overflow-hidden animate-sheet-up">
        {/* Classic carrier status bar */}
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
              aria-label="Fechar simulador USSD"
              className="w-8 h-8 rounded-full bg-[#2F352E] flex items-center justify-center text-[#F7F5EF] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Authentic USSD text body */}
        <div className="p-5 space-y-4">
          <pre className="whitespace-pre-wrap font-mono text-sm leading-relaxed text-[#F7F5EF] bg-[#131711] rounded-2xl p-4 border border-[#2F352E] min-h-[190px]">
            {screen.text}
          </pre>

          {statusError ? (
            <p className="text-xs font-semibold text-[#FFC531] font-mono">{statusError}</p>
          ) : null}

          {/* Quick tap USSD helper chips */}
          {screen.quickOptions && screen.quickOptions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {screen.quickOptions.map((opt) => (
                <button
                  key={`${opt.label}-${opt.value}`}
                  type="button"
                  onClick={() => handleSubmitValue(opt.value)}
                  className="px-3 py-2 rounded-xl bg-[#2B332A] hover:bg-[#384336] border border-[#455043] text-xs font-mono font-bold text-[#FFC531] cursor-pointer"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : null}

          {/* Classic USSD reply input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmitValue(input);
            }}
            className="space-y-3"
          >
            <input
              type="text"
              inputMode="numeric"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escreve o número da opção..."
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
                className="min-h-[52px] rounded-xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-sm cursor-pointer"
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

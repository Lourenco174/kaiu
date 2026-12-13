import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Phone,
  ShieldCheck,
  UserCheck,
  WifiOff,
  Wallet,
  Loader2,
} from 'lucide-react';
import { ActionResult, Contact, KaiuCelebration, KaiuState } from '../types/kaiu';
import {
  extractLocalDigits,
  formatKz,
  formatKzNumber,
  normalizeAngolanPhone,
} from '../utils/format';
import { PinModal } from '../components/PinModal';

interface SendScreenProps {
  state: KaiuState;
  prefill?: { phone: string; amountKz?: number } | null;
  onClearPrefill?: () => void;
  onLookupRecipient: (phone: string) => Promise<{
    ok: boolean;
    registered?: boolean;
    name?: string;
    phone?: string;
    message?: string;
  }>;
  onSend: (params: {
    recipientName: string;
    recipientPhone: string;
    amountKz: number;
    pin: string;
    useOfflinePocket?: boolean;
    note?: string;
  }) => Promise<ActionResult>;
  onCelebrate: (c: KaiuCelebration) => void;
}

const QUICK_AMOUNTS = [50, 500, 2000, 5000];

export const SendScreen: React.FC<SendScreenProps> = ({
  state,
  prefill,
  onClearPrefill,
  onLookupRecipient,
  onSend,
  onCelebrate,
}) => {
  const [step, setStep] = useState<'recipient' | 'amount' | 'confirm'>('recipient');
  const [phoneInput, setPhoneInput] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientRegistered, setRecipientRegistered] = useState(true);
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [useOfflinePocket, setUseOfflinePocket] = useState(
    state.connectionMode === 'offline'
  );
  const [lookingUp, setLookingUp] = useState(false);
  const [error, setError] = useState('');
  const [pinOpen, setPinOpen] = useState(false);

  // Support deep link / scanned user QR prefill (?pay=923...&amount=5000)
  useEffect(() => {
    if (!prefill?.phone) return;
    const digits = extractLocalDigits(prefill.phone);
    if (digits.length !== 9) return;

    let cancelled = false;
    setLookingUp(true);
    void onLookupRecipient(digits).then((res) => {
      if (cancelled) return;
      setLookingUp(false);
      if (!res.ok) {
        setError(res.message || 'Número inválido.');
        onClearPrefill?.();
        return;
      }
      setRecipientName(res.name || normalizeAngolanPhone(digits));
      setRecipientPhone(res.phone || normalizeAngolanPhone(digits));
      setRecipientRegistered(Boolean(res.registered));
      if (prefill.amountKz && prefill.amountKz > 0) {
        setAmountText(String(prefill.amountKz));
      }
      setStep('amount');
      onClearPrefill?.();
    });
    return () => {
      cancelled = true;
    };
  }, [prefill, onLookupRecipient, onClearPrefill]);

  const numericAmount = Number(amountText.replace(/\D/g, '')) || 0;
  const availableBalance = useOfflinePocket
    ? state.user.offlineBalanceKz
    : state.user.balanceKz;

  const chooseContact = (c: Contact) => {
    setError('');
    setRecipientName(c.name);
    setRecipientPhone(c.phone);
    setRecipientRegistered(true);
    setUseOfflinePocket(state.connectionMode === 'offline');
    setStep('amount');
  };

  const continueWithTypedPhone = async () => {
    const localDigits = extractLocalDigits(phoneInput);
    if (localDigits.length !== 9) {
      setError('Escreve os 9 números do telemóvel (ex: 924 781 305).');
      return;
    }
    if (localDigits === state.user.digits) {
      setError('Não podes enviar dinheiro para o teu próprio número.');
      return;
    }

    setLookingUp(true);
    setError('');
    try {
      const res = await onLookupRecipient(localDigits);
      if (!res.ok) {
        setError(res.message || 'Não foi possível confirmar o número.');
        return;
      }
      setRecipientName(res.name || normalizeAngolanPhone(localDigits));
      setRecipientPhone(res.phone || normalizeAngolanPhone(localDigits));
      setRecipientRegistered(Boolean(res.registered));
      setUseOfflinePocket(state.connectionMode === 'offline');
      setStep('amount');
    } finally {
      setLookingUp(false);
    }
  };

  const continueToConfirm = () => {
    if (numericAmount < 10) {
      setError('O valor mínimo para enviar é 10 Kz.');
      return;
    }
    if (numericAmount > availableBalance) {
      setError(
        useOfflinePocket
          ? 'O Bolso Offline não chega para este valor. Escolhe um valor menor ou usa o saldo principal.'
          : 'O saldo principal não chega para este valor. Carrega num agente ou escolhe um valor menor.'
      );
      return;
    }
    setError('');
    setStep('confirm');
  };

  const handlePinSubmit = async (pin: string) => {
    const res = await onSend({
      recipientName,
      recipientPhone,
      amountKz: numericAmount,
      pin,
      useOfflinePocket,
      note,
    });
    if (!res.ok) {
      return { ok: false, message: res.message || 'Não foi possível concluir o envio.' };
    }

    setPinOpen(false);
    const finalName = res.recipientName || recipientName;
    onCelebrate({
      title: 'KAIU!',
      amountLabel: formatKz(numericAmount),
      recipientLabel: `Enviado para ${finalName}`,
      subDetail: res.recipientRegistered === false
        ? `${recipientPhone} • Fica guardado até abrir conta KAIU`
        : `${recipientPhone} • Taxa 0 Kz (Promoção)`,
      receiptCode: res.receiptCode,
      isOffline: useOfflinePocket || state.connectionMode !== 'online',
      voiceText: `KAIU! Enviou ${formatKzNumber(numericAmount)} Kwanzas para ${finalName}.`,
    });

    setStep('recipient');
    setPhoneInput('');
    setAmountText('');
    setNote('');
    return { ok: true };
  };

  // STEP 1: Choose registered KAIU user or type +244 phone
  if (step === 'recipient') {
    return (
      <div className="px-4 pt-4 pb-6 space-y-5">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-[#131711]">
            Enviar dinheiro
          </h1>
          <p className="text-sm text-[#5A6056] mt-1">
            Escreve qualquer número +244 de Angola ou escolhe uma pessoa já na KAIU.
          </p>
        </div>

        <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-3">
          <label htmlFor="send-phone" className="block text-sm font-bold text-[#131711]">
            Número de telemóvel do destinatário
          </label>
          <div className="flex items-center rounded-2xl bg-[#F7F5EF] border-2 border-[#0B6B3A]/40 focus-within:border-[#0B6B3A] px-3.5 min-h-[58px]">
            <Phone className="w-5 h-5 text-[#0B6B3A] mr-2 shrink-0" />
            <span className="font-display font-extrabold text-base text-[#0B6B3A] pr-2.5 border-r border-[#D4CEBE]">
              +244
            </span>
            <input
              id="send-phone"
              type="tel"
              inputMode="numeric"
              value={phoneInput}
              onChange={(e) => {
                setError('');
                setPhoneInput(extractLocalDigits(e.target.value));
              }}
              placeholder="924 781 305"
              className="w-full pl-2.5 bg-transparent font-display font-extrabold text-lg text-[#131711] outline-none tabular-nums"
            />
          </div>

          {error ? (
            <p className="text-xs font-semibold text-[#C83E2B]">{error}</p>
          ) : null}

          <button
            type="button"
            disabled={lookingUp}
            onClick={() => void continueWithTypedPhone()}
            className="w-full min-h-[56px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {lookingUp ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>A verificar destinatário...</span>
              </>
            ) : (
              <>
                <span>Continuar com este número</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </div>

        <section className="space-y-2.5">
          <h2 className="font-display font-extrabold text-base text-[#131711]">
            Pessoas na KAIU ({state.contacts.length})
          </h2>

          {state.contacts.length === 0 ? (
            <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-5 text-center">
              <p className="text-sm font-bold text-[#131711]">
                Ainda não há outros telemóveis registados
              </p>
              <p className="text-xs text-[#5A6056] mt-1">
                Podes enviar já para qualquer número +244 acima — assim que a pessoa abrir a KAIU, o dinheiro já lá está!
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {state.contacts.map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  onClick={() => chooseContact(contact)}
                  className="w-full min-h-[72px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] active:bg-[#E6F2EB] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-full bg-[#EAE5D9] text-[#0B6B3A] font-display font-extrabold text-base flex items-center justify-center shrink-0">
                      {contact.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display font-extrabold text-base text-[#131711] truncate">
                        {contact.name}
                      </p>
                      <p className="text-xs text-[#5A6056] tabular-nums">
                        {contact.phone} • {contact.note}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-[#0B6B3A] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // STEP 2: Enter Amount
  if (step === 'amount') {
    return (
      <div className="px-4 pt-4 pb-6 space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setError('');
              setStep('recipient');
            }}
            aria-label="Voltar"
            className="w-11 h-11 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0B6B3A]">Enviar para</p>
            <h1 className="font-display font-extrabold text-xl text-[#131711] leading-tight truncate">
              {recipientName}
            </h1>
          </div>
        </div>

        <div className="rounded-3xl bg-[#FFFFFF] border-2 border-[#0B6B3A] p-5 text-center">
          <label htmlFor="send-amount" className="text-xs font-bold uppercase tracking-wider text-[#5A6056]">
            Quanto vais enviar?
          </label>
          <div className="mt-2 flex items-baseline justify-center gap-2">
            <input
              id="send-amount"
              type="text"
              inputMode="numeric"
              autoFocus
              value={numericAmount > 0 ? formatKzNumber(numericAmount) : ''}
              onChange={(e) => {
                setError('');
                const digits = e.target.value.replace(/\D/g, '').slice(0, 7);
                setAmountText(digits);
              }}
              placeholder="0"
              className="w-48 text-center bg-transparent font-display font-extrabold text-4xl text-[#131711] outline-none tabular-nums"
            />
            <span className="font-display font-extrabold text-2xl text-[#0B6B3A]">Kz</span>
          </div>

          <div className="grid grid-cols-4 gap-2 mt-4">
            {QUICK_AMOUNTS.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setError('');
                  setAmountText(String(val));
                }}
                className={`min-h-[42px] rounded-xl text-xs font-bold tabular-nums cursor-pointer ${
                  numericAmount === val
                    ? 'bg-[#0B6B3A] text-[#F7F5EF]'
                    : 'bg-[#F7F5EF] text-[#131711] border border-[#E5DFD2]'
                }`}
              >
                {formatKzNumber(val)}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#5A6056]">
            De onde sai o dinheiro?
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setUseOfflinePocket(false);
                setError('');
              }}
              className={`rounded-2xl p-3.5 border-2 text-left cursor-pointer ${
                !useOfflinePocket
                  ? 'border-[#0B6B3A] bg-[#E6F2EB]'
                  : 'border-[#E5DFD2] bg-[#FFFFFF]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B6B3A]">
                <Wallet className="w-4 h-4" />
                <span>Saldo Principal</span>
              </div>
              <p className="font-display font-extrabold text-base text-[#131711] tabular-nums mt-1">
                {formatKz(state.user.balanceKz)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setUseOfflinePocket(true);
                setError('');
              }}
              className={`rounded-2xl p-3.5 border-2 text-left cursor-pointer ${
                useOfflinePocket
                  ? 'border-[#0B6B3A] bg-[#FFF5D6]'
                  : 'border-[#E5DFD2] bg-[#FFFFFF]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#805B00]">
                <WifiOff className="w-4 h-4" />
                <span>Bolso Offline</span>
              </div>
              <p className="font-display font-extrabold text-base text-[#131711] tabular-nums mt-1">
                {formatKz(state.user.offlineBalanceKz)}
              </p>
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="send-note" className="block text-xs font-bold text-[#5A6056] mb-1.5">
            Motivo (opcional)
          </label>
          <input
            id="send-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ex: Compra, táxi, família..."
            className="w-full min-h-[52px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] px-4 text-sm font-medium text-[#131711] outline-none focus:border-[#0B6B3A]"
          />
        </div>

        {error ? (
          <div className="rounded-2xl bg-[#FDECE9] border border-[#C83E2B]/30 px-4 py-3 text-sm font-semibold text-[#C83E2B]">
            {error}
          </div>
        ) : null}

        <button
          type="button"
          onClick={continueToConfirm}
          className="w-full min-h-[58px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-lg flex items-center justify-center gap-2 cursor-pointer shadow-sm"
        >
          <span>Rever e confirmar</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    );
  }

  // STEP 3: Explicit recipient NAME verification before PIN
  return (
    <div className="px-4 pt-4 pb-6 space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setStep('amount')}
          aria-label="Voltar"
          className="w-11 h-11 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display font-extrabold text-xl text-[#131711]">
          Confirma antes de mandar
        </h1>
      </div>

      <div className="rounded-[26px] bg-[#0B6B3A] text-[#F7F5EF] p-5 text-center space-y-2">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFC531] text-[#131711] flex items-center justify-center">
          <UserCheck className="w-8 h-8" />
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#FFC531]">
          {recipientRegistered
            ? 'Nome verificado do destinatário'
            : 'Destinatário ainda sem conta KAIU'}
        </p>
        <p className="font-display font-extrabold text-2xl text-[#F7F5EF]">
          {recipientName}
        </p>
        <p className="text-sm text-[#F7F5EF]/80 tabular-nums">{recipientPhone}</p>
        {!recipientRegistered ? (
          <p className="text-xs text-[#FFC531]/90 pt-1">
            O dinheiro fica guardado e cai na conta assim que este número abrir a KAIU.
          </p>
        ) : null}
      </div>

      <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-[#5A6056]">Valor a enviar</span>
          <span className="font-display font-extrabold text-xl text-[#131711] tabular-nums">
            {formatKz(numericAmount)}
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-[#F0ECE2] pt-3">
          <span className="text-[#5A6056]">Taxa KAIU</span>
          <span className="font-bold text-[#0B6B3A]">0 Kz (Promoção • normal 0,5%)</span>
        </div>
        <div className="flex items-center justify-between border-t border-[#F0ECE2] pt-3">
          <span className="text-[#5A6056]">Origem</span>
          <span className="font-bold text-[#131711]">
            {useOfflinePocket ? 'Bolso Offline (sem rede)' : 'Saldo Principal'}
          </span>
        </div>
      </div>

      <div className="rounded-2xl bg-[#FFF5D6] border border-[#FFC531] px-4 py-3 flex items-start gap-2.5 text-xs text-[#131711]">
        <ShieldCheck className="w-5 h-5 text-[#0B6B3A] shrink-0 mt-0.5" />
        <p>
          Verifica se o destinatário <strong>{recipientName}</strong> está certo antes de colocar o teu PIN.
        </p>
      </div>

      <button
        type="button"
        onClick={() => setPinOpen(true)}
        className="w-full min-h-[60px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-lg cursor-pointer shadow-sm"
      >
        Confirmar com PIN
      </button>

      <PinModal
        open={pinOpen}
        title="Confirmar envio KAIU"
        summaryLine={`Enviar para ${recipientName}`}
        amountLabel={formatKz(numericAmount)}
        onSubmitPin={handlePinSubmit}
        onCancel={() => setPinOpen(false)}
      />
    </div>
  );
};

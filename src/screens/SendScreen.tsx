import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Phone,
  ShieldCheck,
  UserCheck,
  WifiOff,
  Wallet,
} from 'lucide-react';
import { Contact, KaiuCelebration, KaiuState } from '../types/kaiu';
import { resolveRecipientName } from '../data/seed';
import {
  extractLocalDigits,
  formatKz,
  formatKzNumber,
  normalizeAngolanPhone,
} from '../utils/format';
import { PinModal } from '../components/PinModal';

interface SendScreenProps {
  state: KaiuState;
  onSend: (params: {
    recipientName: string;
    recipientPhone: string;
    amountKz: number;
    useOfflinePocket?: boolean;
    note?: string;
  }) => { ok: boolean; message?: string };
  onCelebrate: (c: KaiuCelebration) => void;
}

const QUICK_AMOUNTS = [1000, 2500, 5000, 10000];

export const SendScreen: React.FC<SendScreenProps> = ({
  state,
  onSend,
  onCelebrate,
}) => {
  // steps: 'recipient' -> 'amount' -> 'confirm'
  const [step, setStep] = useState<'recipient' | 'amount' | 'confirm'>('recipient');
  const [phoneInput, setPhoneInput] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [amountText, setAmountText] = useState('5000');
  const [note, setNote] = useState('');
  const [useOfflinePocket, setUseOfflinePocket] = useState(
    state.connectionMode === 'offline'
  );
  const [error, setError] = useState('');
  const [pinOpen, setPinOpen] = useState(false);

  const sendableContacts = state.contacts.filter((c) => !c.isSelf);
  const numericAmount = Number(amountText.replace(/\D/g, '')) || 0;
  const availableBalance = useOfflinePocket
    ? state.user.offlineBalanceKz
    : state.user.balanceKz;

  const chooseContact = (c: Contact) => {
    setError('');
    setRecipientName(c.name);
    setRecipientPhone(c.phone);
    setUseOfflinePocket(state.connectionMode === 'offline');
    setStep('amount');
  };

  const continueWithTypedPhone = () => {
    const localDigits = extractLocalDigits(phoneInput);
    if (localDigits.length < 9) {
      setError('Escreve os 9 números do telemóvel (ex: 924 781 305).');
      return;
    }
    const normalized = normalizeAngolanPhone(localDigits);
    const knownContact = state.contacts.find(
      (c) => extractLocalDigits(c.phone) === localDigits
    );
    setError('');
    setRecipientName(knownContact ? knownContact.name : resolveRecipientName(localDigits));
    setRecipientPhone(normalized);
    setUseOfflinePocket(state.connectionMode === 'offline');
    setStep('amount');
  };

  const continueToConfirm = () => {
    if (numericAmount < 100) {
      setError('O valor mínimo para enviar é 100 Kz.');
      return;
    }
    if (numericAmount > availableBalance) {
      setError(
        useOfflinePocket
          ? 'O Bolso Offline não chega para este valor. Escolhe um valor menor ou usa o saldo principal.'
          : 'O saldo principal não chega para este valor. Escolhe um valor menor.'
      );
      return;
    }
    setError('');
    setStep('confirm');
  };

  const executeSendAfterPin = () => {
    setPinOpen(false);
    const res = onSend({
      recipientName,
      recipientPhone,
      amountKz: numericAmount,
      useOfflinePocket,
      note,
    });
    if (!res.ok) {
      setError(res.message || 'Não foi possível concluir o envio.');
      return;
    }

    const amountLabel = formatKz(numericAmount);
    onCelebrate({
      title: 'KAIU!',
      amountLabel,
      recipientLabel: `Enviado para ${recipientName}`,
      subDetail: `${recipientPhone} • Taxa 0 Kz`,
      isOffline: useOfflinePocket || state.connectionMode !== 'online',
      voiceText: `KAIU! Enviou ${formatKzNumber(numericAmount)} Kwanzas para ${recipientName}.`,
    });

    // Reset screen cleanly for next send
    setStep('recipient');
    setPhoneInput('');
    setNote('');
  };

  // STEP 1: Choose contact or enter +244 phone
  if (step === 'recipient') {
    return (
      <div className="px-4 pt-4 pb-6 space-y-5">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-[#131711]">
            Enviar dinheiro
          </h1>
          <p className="text-sm text-[#5A6056] mt-1">
            Escolhe um contacto ou escreve o número +244. Sem taxa entre contas KAIU.
          </p>
        </div>

        {/* Manual +244 input */}
        <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-3">
          <label htmlFor="send-phone" className="block text-sm font-bold text-[#131711]">
            Escrever número de telemóvel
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
            onClick={continueWithTypedPhone}
            className="w-full min-h-[56px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Continuar com este número</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        {/* Contacts */}
        <section className="space-y-2.5">
          <h2 className="font-display font-extrabold text-base text-[#131711]">
            Contactos frequentes
          </h2>
          <div className="space-y-2.5">
            {sendableContacts.map((contact) => (
              <button
                key={contact.id}
                type="button"
                onClick={() => chooseContact(contact)}
                className="w-full min-h-[72px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] active:bg-[#E6F2EB] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-[#0B6B3A] text-[#FFC531] font-display font-extrabold text-base flex items-center justify-center shrink-0">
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
        </section>
      </div>
    );
  }

  // STEP 2: Enter amount & wallet source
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
          <div>
            <p className="text-xs font-semibold text-[#0B6B3A]">Enviar para</p>
            <h1 className="font-display font-extrabold text-xl text-[#131711] leading-tight">
              {recipientName}
            </h1>
          </div>
        </div>

        {/* Amount input card */}
        <div className="rounded-3xl bg-[#FFFFFF] border-2 border-[#0B6B3A] p-5 text-center">
          <label htmlFor="send-amount" className="text-xs font-bold uppercase tracking-wider text-[#5A6056]">
            Quanto vais enviar?
          </label>
          <div className="mt-2 flex items-baseline justify-center gap-2">
            <input
              id="send-amount"
              type="text"
              inputMode="numeric"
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

        {/* Source wallet toggle (Principal vs Bolso Offline) */}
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

        {/* Optional short note */}
        <div>
          <label htmlFor="send-note" className="block text-xs font-bold text-[#5A6056] mb-1.5">
            Motivo (opcional)
          </label>
          <input
            id="send-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ex: Compra de peixe, táxi, ajuda..."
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
          className="w-full min-h-[58px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-lg flex items-center justify-center gap-2 cursor-pointer shadow-sm"
        >
          <span>Rever e confirmar</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    );
  }

  // STEP 3: Explicit Recipient NAME confirmation before PIN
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

      {/* Prominent verified recipient NAME card */}
      <div className="rounded-[26px] bg-[#0B6B3A] text-[#F7F5EF] p-5 text-center space-y-2">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFC531] text-[#131711] flex items-center justify-center">
          <UserCheck className="w-8 h-8" />
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#FFC531]">
          Nome verificado do destinatário
        </p>
        <p className="font-display font-extrabold text-2xl text-[#F7F5EF]">
          {recipientName}
        </p>
        <p className="text-sm text-[#F7F5EF]/80 tabular-nums">{recipientPhone}</p>
      </div>

      {/* Details card */}
      <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-[#5A6056]">Valor a enviar</span>
          <span className="font-display font-extrabold text-xl text-[#131711] tabular-nums">
            {formatKz(numericAmount)}
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-[#F0ECE2] pt-3">
          <span className="text-[#5A6056]">Taxa KAIU</span>
          <span className="font-bold text-[#0B6B3A]">Grátis (0 Kz)</span>
        </div>
        <div className="flex items-center justify-between border-t border-[#F0ECE2] pt-3">
          <span className="text-[#5A6056]">Origem</span>
          <span className="font-bold text-[#131711]">
            {useOfflinePocket ? 'Bolso Offline (sem rede)' : 'Saldo Principal'}
          </span>
        </div>
        {note.trim() ? (
          <div className="flex items-center justify-between border-t border-[#F0ECE2] pt-3">
            <span className="text-[#5A6056]">Motivo</span>
            <span className="font-semibold text-[#131711]">{note.trim()}</span>
          </div>
        ) : null}
      </div>

      <div className="rounded-2xl bg-[#FFF5D6] border border-[#FFC531] px-4 py-3 flex items-start gap-2.5 text-xs text-[#131711]">
        <ShieldCheck className="w-5 h-5 text-[#0B6B3A] shrink-0 mt-0.5" />
        <p>
          Verifica se o nome <strong>{recipientName}</strong> está certo antes de colocar o teu PIN.
        </p>
      </div>

      {error ? (
        <div className="rounded-2xl bg-[#FDECE9] border border-[#C83E2B]/30 px-4 py-3 text-sm font-semibold text-[#C83E2B]">
          {error}
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setPinOpen(true)}
        className="w-full min-h-[60px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-lg cursor-pointer shadow-sm"
      >
        Confirmar com PIN
      </button>

      <PinModal
        open={pinOpen}
        expectedPin={state.user.pin}
        title="Confirmar envio KAIU"
        summaryLine={`Enviar para ${recipientName}`}
        amountLabel={formatKz(numericAmount)}
        onConfirm={executeSendAfterPin}
        onCancel={() => setPinOpen(false)}
      />
    </div>
  );
};

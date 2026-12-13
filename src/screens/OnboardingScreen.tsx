import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Delete,
  Smartphone,
  WifiOff,
  Store,
  Check,
  Loader2,
  Gift,
} from 'lucide-react';
import { KaiuLogo } from '../components/KaiuLogo';
import { ActionResult } from '../types/kaiu';
import { extractLocalDigits, formatKz, normalizeAngolanPhone } from '../utils/format';

interface OnboardingScreenProps {
  onCheckPhone: (phone: string) => Promise<{
    ok: boolean;
    exists?: boolean;
    firstName?: string;
    hasPendingBalance?: boolean;
    pendingBalanceKz?: number;
    message?: string;
  }>;
  onRegister: (phone: string, name: string, pin: string) => Promise<ActionResult>;
  onLogin: (phone: string, pin: string) => Promise<ActionResult>;
  onSuccess: () => void;
}

const SLIDES = [
  {
    id: 0,
    tag: '1 de 3',
    title: 'Sem conta bancária',
    body: 'Abres a tua KAIU em menos de 1 minuto só com o teu número de telemóvel. Sem papelada, sem filas no banco.',
    highlight: 'Só precisas do teu +244',
    icon: Smartphone,
  },
  {
    id: 1,
    tag: '2 de 3',
    title: 'Sem internet também funciona',
    body: 'Mesmo quando acaba o saldo de dados ou falha a rede, continuas a pagar com o Bolso Offline ou pelo menu *404#.',
    highlight: 'Bolso Offline + USSD *404#',
    icon: WifiOff,
  },
  {
    id: 2,
    tag: '3 de 3',
    title: 'Agentes em todos os mercados',
    body: 'Deposita e levanta dinheiro vivo perto de ti: Congolenses, Zango, Kikolo, Cazenga e muitos outros bairros.',
    highlight: 'Dinheiro na mão quando precisas',
    icon: Store,
  },
];

const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  onCheckPhone,
  onRegister,
  onLogin,
  onSuccess,
}) => {
  // 0, 1, 2 = slides; 3 = enter phone; 4 = register name (new user); 5 = PIN (login or create)
  const [step, setStep] = useState(0);
  const [phoneInput, setPhoneInput] = useState('');
  const [accountExists, setAccountExists] = useState(false);
  const [existingFirstName, setExistingFirstName] = useState('');
  const [pendingBalanceKz, setPendingBalanceKz] = useState(0);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleCheckPhone = async () => {
    const digits = extractLocalDigits(phoneInput);
    if (digits.length !== 9) {
      setError('Escreve os 9 números do teu telemóvel em Angola (ex: 923 123 456).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await onCheckPhone(digits);
      if (!res.ok) {
        setError(res.message || 'Não foi possível verificar o número agora.');
        return;
      }
      if (res.exists) {
        setAccountExists(true);
        setExistingFirstName(res.firstName || '');
        setPendingBalanceKz(0);
        setPin('');
        setStep(5);
      } else {
        setAccountExists(false);
        setExistingFirstName('');
        setPendingBalanceKz(res.pendingBalanceKz || 0);
        setStep(4);
      }
    } catch {
      setError('Sem ligação à internet. Tenta outra vez.');
    } finally {
      setBusy(false);
    }
  };

  const handleNameContinue = () => {
    if (name.trim().length < 2) {
      setError('Escreve o teu nome completo para as pessoas te reconhecerem.');
      return;
    }
    setError('');
    setPin('');
    setStep(5);
  };

  const handlePinKey = async (k: string) => {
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
      const formattedPhone = normalizeAngolanPhone(phoneInput);
      try {
        const res = accountExists
          ? await onLogin(formattedPhone, next)
          : await onRegister(formattedPhone, name.trim(), next);

        if (!res.ok) {
          setError(res.message || 'Verifica os teus dados e tenta outra vez.');
          setPin('');
          return;
        }
        onSuccess();
      } finally {
        setBusy(false);
      }
    }
  };

  // Slides 1–3
  if (step < 3) {
    const slide = SLIDES[step];
    const SlideIcon = slide.icon;

    return (
      <div className="min-h-full bg-[#F7F5EF] flex flex-col justify-between p-6">
        <div className="flex items-center justify-between">
          <KaiuLogo variant="wordmark" size={34} />
          <button
            type="button"
            onClick={() => setStep(3)}
            className="text-sm font-bold text-[#0B6B3A] px-3 py-2 rounded-xl hover:bg-[#E6F2EB] cursor-pointer"
          >
            Entrar
          </button>
        </div>

        <div className="my-auto py-6">
          <div className="w-full rounded-[28px] bg-[#0B6B3A] p-7 mb-7 relative overflow-hidden flex flex-col items-center text-center">
            <div className="w-24 h-24 rounded-[26px] bg-[#08502B] border border-[#F7F5EF]/15 flex items-center justify-center relative mb-4">
              <SlideIcon className="w-12 h-12 text-[#F7F5EF]" strokeWidth={2.1} />
              <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-[#FFC531] text-[#131711] flex items-center justify-center shadow-sm">
                <Check className="w-4 h-4" strokeWidth={3} />
              </span>
            </div>
            <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-[#FFC531] text-[#131711] font-bold text-xs">
              {slide.highlight}
            </span>
          </div>

          <span className="inline-block text-xs font-bold uppercase tracking-wider text-[#0B6B3A] mb-2">
            Passo {slide.tag}
          </span>
          <h1 className="font-display font-extrabold text-[28px] leading-tight text-[#131711]">
            {slide.title}
          </h1>
          <p className="text-base text-[#5A6056] leading-relaxed mt-3">{slide.body}</p>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-center gap-2">
            {SLIDES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Ir para ecrã ${s.id + 1}`}
                onClick={() => setStep(s.id)}
                className={`h-2.5 rounded-full transition-all cursor-pointer ${
                  step === s.id ? 'w-8 bg-[#0B6B3A]' : 'w-2.5 bg-[#D4CEBE]'
                }`}
              />
            ))}
          </div>

          <div className="flex gap-3">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                aria-label="Voltar"
                className="min-h-[58px] w-16 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center text-[#131711] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-6 h-6" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="flex-1 min-h-[58px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-lg flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <span>{step === 2 ? 'Começar agora' : 'Seguinte'}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 3: Enter Phone Number (+244)
  if (step === 3) {
    return (
      <div className="min-h-full bg-[#F7F5EF] flex flex-col justify-between p-6">
        <div>
          <div className="flex items-center justify-between mb-6">
            <button
              type="button"
              onClick={() => setStep(2)}
              aria-label="Voltar"
              className="w-11 h-11 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center text-[#131711] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <KaiuLogo variant="wordmark" size={30} />
            <div className="w-11" />
          </div>

          <span className="inline-block text-xs font-bold uppercase tracking-wider text-[#0B6B3A] mb-1">
            Entrar ou criar conta
          </span>
          <h1 className="font-display font-extrabold text-[26px] leading-tight text-[#131711]">
            Qual é o teu número de telemóvel?
          </h1>
          <p className="text-sm text-[#5A6056] mt-2">
            Se já tens conta KAIU vais entrar com o teu PIN. Se é a primeira vez, abrimos a tua carteira já.
          </p>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="kaiu-phone" className="block text-sm font-bold text-[#131711] mb-2">
                Telemóvel (Angola)
              </label>
              <div className="flex items-center rounded-2xl bg-[#FFFFFF] border-2 border-[#0B6B3A] px-4 min-h-[62px]">
                <span className="font-display font-extrabold text-lg text-[#0B6B3A] pr-3 border-r border-[#E5DFD2]">
                  +244
                </span>
                <input
                  id="kaiu-phone"
                  type="tel"
                  inputMode="numeric"
                  autoFocus
                  value={phoneInput}
                  onChange={(e) => {
                    setError('');
                    setPhoneInput(extractLocalDigits(e.target.value));
                  }}
                  placeholder="923 123 456"
                  className="w-full pl-3 bg-transparent font-display font-extrabold text-xl text-[#131711] outline-none tabular-nums"
                />
              </div>
            </div>

            {error ? (
              <div className="rounded-2xl bg-[#FDECE9] border border-[#C83E2B]/30 px-4 py-3 text-sm font-semibold text-[#C83E2B]">
                {error}
              </div>
            ) : null}
          </div>
        </div>

        <div className="pt-6">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCheckPhone()}
            className="w-full min-h-[58px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-lg flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
          >
            {busy ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>A verificar número...</span>
              </>
            ) : (
              <>
                <span>Continuar</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // Step 4: New Account Name
  if (step === 4) {
    return (
      <div className="min-h-full bg-[#F7F5EF] flex flex-col justify-between p-6">
        <div>
          <div className="flex items-center justify-between mb-6">
            <button
              type="button"
              onClick={() => setStep(3)}
              aria-label="Voltar"
              className="w-11 h-11 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center text-[#131711] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="text-xs font-bold text-[#0B6B3A] tabular-nums">
              {normalizeAngolanPhone(phoneInput)}
            </span>
            <div className="w-11" />
          </div>

          {pendingBalanceKz > 0 ? (
            <div className="mb-5 rounded-2xl bg-[#FFF5D6] border-2 border-[#FFC531] p-4 flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#0B6B3A] text-[#FFC531] flex items-center justify-center shrink-0">
                <Gift className="w-6 h-6" />
              </div>
              <div>
                <p className="font-display font-extrabold text-sm text-[#131711]">
                  Tens {formatKz(pendingBalanceKz)} à tua espera!
                </p>
                <p className="text-xs text-[#5A6056]">
                  Conclui o registo para usar o dinheiro que já caiu neste número.
                </p>
              </div>
            </div>
          ) : null}

          <span className="inline-block text-xs font-bold uppercase tracking-wider text-[#0B6B3A] mb-1">
            Nova conta KAIU
          </span>
          <h1 className="font-display font-extrabold text-[26px] leading-tight text-[#131711]">
            Como te chamas?
          </h1>
          <p className="text-sm text-[#5A6056] mt-2">
            Este nome aparece quando alguém confirmar um envio para o teu telemóvel.
          </p>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="kaiu-name" className="block text-sm font-bold text-[#131711] mb-2">
                Nome completo
              </label>
              <input
                id="kaiu-name"
                type="text"
                autoFocus
                value={name}
                onChange={(e) => {
                  setError('');
                  setName(e.target.value);
                }}
                placeholder="Ex: Maria Fernandes"
                className="w-full rounded-2xl bg-[#FFFFFF] border-2 border-[#0B6B3A] px-4 min-h-[60px] text-lg font-bold text-[#131711] outline-none"
              />
            </div>

            {error ? (
              <div className="rounded-2xl bg-[#FDECE9] border border-[#C83E2B]/30 px-4 py-3 text-sm font-semibold text-[#C83E2B]">
                {error}
              </div>
            ) : null}
          </div>
        </div>

        <div className="pt-6">
          <button
            type="button"
            onClick={handleNameContinue}
            className="w-full min-h-[58px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-lg flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <span>Escolher o meu PIN</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  // Step 5: Enter PIN (Login or Create)
  return (
    <div className="min-h-full bg-[#F7F5EF] flex flex-col justify-between p-6">
      <div>
        <div className="flex items-center justify-between mb-5">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setPin('');
              setError('');
              setStep(accountExists ? 3 : 4);
            }}
            aria-label="Voltar"
            className="w-11 h-11 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center text-[#131711] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-xs font-bold text-[#0B6B3A] tabular-nums">
            {normalizeAngolanPhone(phoneInput)}
          </span>
          <div className="w-11" />
        </div>

        <h1 className="font-display font-extrabold text-[26px] leading-tight text-[#131711] text-center">
          {accountExists
            ? `Olá, ${existingFirstName || 'bem-vindo'}!`
            : 'Cria o teu PIN de 4 números'}
        </h1>
        <p className="text-sm text-[#5A6056] text-center mt-2">
          {accountExists
            ? 'Escreve o teu PIN de 4 números para abrir a carteira.'
            : 'Vais usar este PIN para confirmar envios e levantamentos.'}
        </p>

        <div className="flex items-center justify-center gap-4 mt-7 mb-3">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <div
                key={idx}
                className={`w-14 h-14 rounded-2xl border-2 flex items-center justify-center transition-all ${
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
                  <span className="w-4 h-4 rounded-full bg-[#FFC531]" />
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="min-h-[28px] flex items-center justify-center">
          {error ? (
            <p className="text-xs font-semibold text-[#C83E2B] text-center">{error}</p>
          ) : busy ? (
            <p className="text-xs font-semibold text-[#0B6B3A] text-center">
              {accountExists ? 'A abrir a tua conta...' : 'A criar a tua carteira KAIU...'}
            </p>
          ) : null}
        </div>
      </div>

      <div className="pt-4">
        <div className="grid grid-cols-3 gap-3">
          {PAD_KEYS.map((key, idx) => {
            if (key === '') return <div key={`sp-${idx}`} />;
            if (key === 'back') {
              return (
                <button
                  key="back"
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePinKey('back')}
                  aria-label="Apagar"
                  className="min-h-[60px] rounded-2xl bg-[#EAE5D9] active:bg-[#DDD6C6] flex items-center justify-center text-[#131711] cursor-pointer disabled:opacity-50"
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
                onClick={() => void handlePinKey(key)}
                className="min-h-[60px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] active:bg-[#E6F2EB] font-display font-extrabold text-2xl text-[#131711] cursor-pointer disabled:opacity-50"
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

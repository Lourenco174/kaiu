import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Delete,
  Smartphone,
  WifiOff,
  Store,
  CheckCircle2,
  Loader2,
  Wallet,
  X,
} from 'lucide-react';
import { KaiuLogo } from '../components/KaiuLogo';
import { AngolaFlag, MulembaPatternBg } from '../components/AngolaVisuals';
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

function formatPhoneInputDisplay(digits: string): string {
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)}`;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  onCheckPhone,
  onRegister,
  onLogin,
  onSuccess,
}) => {
  type ViewStep = 'login' | 'register_phone' | 'name' | 'pin' | 'guide';

  const [step, setStep] = useState<ViewStep>('login');
  const [guideIdx, setGuideIdx] = useState(0);
  const [phoneInput, setPhoneInput] = useState('');
  const [accountExists, setAccountExists] = useState(false);
  const [existingFirstName, setExistingFirstName] = useState('');
  const [pendingBalanceKz, setPendingBalanceKz] = useState(0);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [duplicateBlocked, setDuplicateBlocked] = useState(false);
  const [ussdInfoOpen, setUssdInfoOpen] = useState(false);

  const validateDigits = (raw: string): string | null => {
    const digits = extractLocalDigits(raw);
    if (digits.length !== 9 || !digits.startsWith('9')) {
      setError('Escreve um número válido de Angola com 9 dígitos (começa por 9).');
      return null;
    }
    return digits;
  };

  // Smart continue from main Login screen (detects login vs new registration)
  const handleContinueLogin = async () => {
    setDuplicateBlocked(false);
    const digits = validateDigits(phoneInput);
    if (!digits) return;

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
        setStep('pin');
      } else {
        setAccountExists(false);
        setExistingFirstName('');
        setPendingBalanceKz(res.pendingBalanceKz || 0);
        setStep('name');
      }
    } catch {
      setError('Sem ligação à internet. Verifica a tua rede e tenta outra vez.');
    } finally {
      setBusy(false);
    }
  };

  // Explicit "Criar conta só com +244" flow — STRICTLY blocks already registered numbers
  const handleStartRegister = async () => {
    setError('');
    setDuplicateBlocked(false);
    const digits = extractLocalDigits(phoneInput);
    if (digits.length === 0) {
      setStep('register_phone');
      return;
    }
    await handleRegisterPhoneCheck();
  };

  const handleRegisterPhoneCheck = async () => {
    setDuplicateBlocked(false);
    const digits = validateDigits(phoneInput);
    if (!digits) return;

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
        setDuplicateBlocked(true);
        setError(
          'Este número já está cadastrado na KAIU. O mesmo número não pode ser registado duas vezes.'
        );
        return;
      }
      setAccountExists(false);
      setExistingFirstName('');
      setPendingBalanceKz(res.pendingBalanceKz || 0);
      setStep('name');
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
    setStep('pin');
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

  // Optional 3-screen guide ("Como funciona")
  if (step === 'guide') {
    const slide = SLIDES[guideIdx];
    const SlideIcon = slide.icon;

    return (
      <div className="min-h-full bg-[#F7F5EF] flex flex-col justify-between p-6">
        <div className="flex items-center justify-between">
          <KaiuLogo variant="wordmark" size={32} />
          <button
            type="button"
            onClick={() => setStep('login')}
            className="text-sm font-bold text-[#0B6B3A] px-3 py-2 rounded-full hover:bg-[#E6F2EB] cursor-pointer"
          >
            Voltar ao login
          </button>
        </div>

        <div className="my-auto py-6">
          <div className="w-full rounded-[28px] bg-[#0B6B3A] p-7 mb-7 relative overflow-hidden flex flex-col items-center text-center">
            <MulembaPatternBg />
            <div className="relative z-10 w-20 h-20 rounded-[22px] bg-[#08502B] border border-[#F7F5EF]/15 flex items-center justify-center mb-4">
              <SlideIcon className="w-10 h-10 text-[#F7F5EF]" strokeWidth={2.1} />
            </div>
            <span className="relative z-10 inline-flex items-center px-3.5 py-1.5 rounded-full bg-[#FFC531] text-[#131711] font-bold text-xs">
              {slide.highlight}
            </span>
          </div>

          <span className="inline-block text-xs font-bold uppercase tracking-wider text-[#0B6B3A] mb-2">
            Passo {slide.tag}
          </span>
          <h1 className="font-display font-extrabold text-[26px] leading-tight text-[#131711]">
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
                onClick={() => setGuideIdx(s.id)}
                className={`h-2.5 rounded-full transition-all cursor-pointer ${
                  guideIdx === s.id ? 'w-8 bg-[#0B6B3A]' : 'w-2.5 bg-[#D4CEBE]'
                }`}
              />
            ))}
          </div>

          <div className="flex gap-3">
            {guideIdx > 0 ? (
              <button
                type="button"
                onClick={() => setGuideIdx((i) => i - 1)}
                aria-label="Anterior"
                className="min-h-[56px] w-14 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center text-[#131711] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                if (guideIdx < 2) setGuideIdx((i) => i + 1);
                else setStep('login');
              }}
              className="flex-1 min-h-[56px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{guideIdx === 2 ? 'Entrar ou criar conta' : 'Seguinte'}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // OPTION 2 LOGIN: "Mulemba Split Hero" (also handles dedicated new-account phone step)
  if (step === 'login' || step === 'register_phone') {
    const isRegisterOnly = step === 'register_phone';

    return (
      <div className="min-h-full bg-[#F7F5EF] flex flex-col">
        {/* Top ~38% Deep Mulemba Green Hero with Angolan geometric pattern */}
        <div className="relative bg-[#0B6B3A] text-[#F7F5EF] px-6 pt-11 pb-14 text-center overflow-hidden">
          <MulembaPatternBg />

          {isRegisterOnly ? (
            <button
              type="button"
              onClick={() => {
                setError('');
                setDuplicateBlocked(false);
                setStep('login');
              }}
              aria-label="Voltar"
              className="absolute top-4 left-4 z-20 w-10 h-10 rounded-full bg-[#08502B] border border-[#F7F5EF]/20 flex items-center justify-center text-[#F7F5EF] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : null}

          <div className="relative z-10 flex flex-col items-center">
            <div className="w-18 h-18 rounded-[22px] bg-[#F7F5EF] p-1.5 shadow-sm flex items-center justify-center mb-4">
              <KaiuLogo variant="icon" size={58} />
            </div>

            <h1 className="font-display font-extrabold text-[26px] leading-tight text-[#F7F5EF]">
              {isRegisterOnly ? 'Criar conta KAIU' : 'Bem-vindo à KAIU'}
            </h1>

            <span className="mt-2.5 inline-flex items-center px-4 py-1.5 rounded-full bg-[#FFC531] text-[#131711] font-display font-extrabold text-xs tracking-tight">
              Mandou, KAIU.
            </span>
          </div>
        </div>

        {/* Bottom ~62% Rising Curved Branco Areia Sheet */}
        <div className="relative z-10 -mt-6 flex-1 rounded-t-[30px] bg-[#F7F5EF] px-6 pt-7 pb-6 flex flex-col justify-between">
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-extrabold text-xl text-[#131711]">
                {isRegisterOnly
                  ? 'Qual é o teu número +244?'
                  : 'Entra com o teu telemóvel'}
              </h2>
              {isRegisterOnly ? (
                <p className="text-xs text-[#5A6056] mt-1">
                  Cada número de telemóvel só pode ser cadastrado uma vez.
                </p>
              ) : null}
            </div>

            {/* Outlined phone input with Angolan flag + +244 */}
            <div>
              <label htmlFor="kaiu-login-phone" className="sr-only">
                Número de telemóvel em Angola
              </label>
              <div className="flex items-center rounded-2xl bg-[#FFFFFF] border-2 border-[#0B6B3A] px-3.5 min-h-[58px] shadow-2xs">
                <div className="flex items-center gap-2 pr-3 border-r border-[#E5DFD2] shrink-0">
                  <AngolaFlag />
                  <span className="font-display font-extrabold text-base text-[#131711]">
                    +244
                  </span>
                </div>
                <input
                  id="kaiu-login-phone"
                  type="tel"
                  inputMode="numeric"
                  value={formatPhoneInputDisplay(phoneInput)}
                  onChange={(e) => {
                    setError('');
                    setDuplicateBlocked(false);
                    setPhoneInput(extractLocalDigits(e.target.value));
                  }}
                  placeholder="923 000 000"
                  className="w-full pl-3 bg-transparent font-display font-extrabold text-lg text-[#131711] placeholder:text-[#9CA198] outline-none tabular-nums"
                />
              </div>
            </div>

            {/* Clean trust strip */}
            <div className="flex items-center justify-center flex-wrap gap-x-4 gap-y-1.5 text-xs font-medium text-[#131711]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#0B6B3A] shrink-0" />
                <span>Sem conta bancária</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#0B6B3A] shrink-0" />
                <span>Funciona sem internet</span>
              </span>
            </div>

            {/* Validation / duplicate error message */}
            {error ? (
              <div className="rounded-2xl bg-[#FDECE9] border border-[#C83E2B]/30 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-[#C83E2B] leading-relaxed">
                  {error}
                </p>
                {duplicateBlocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setDuplicateBlocked(false);
                      setPin('');
                      setStep('pin');
                    }}
                    className="w-full min-h-[44px] rounded-full bg-[#0B6B3A] text-[#F7F5EF] font-display font-extrabold text-xs cursor-pointer"
                  >
                    Entrar com o meu PIN ({normalizeAngolanPhone(phoneInput)})
                  </button>
                ) : null}
              </div>
            ) : null}

            {/* Primary yellow pill CTA */}
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void (isRegisterOnly
                  ? handleRegisterPhoneCheck()
                  : handleContinueLogin())
              }
              className="w-full min-h-[58px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>A verificar...</span>
                </>
              ) : (
                <>
                  <span>{isRegisterOnly ? 'Verificar e criar conta' : 'Continuar'}</span>
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>

            {!isRegisterOnly ? (
              <>
                <div className="flex items-center gap-3 text-xs text-[#5A6056]">
                  <span className="flex-1 h-px bg-[#E5DFD2]" />
                  <span>ou</span>
                  <span className="flex-1 h-px bg-[#E5DFD2]" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStartRegister()}
                  className="w-full min-h-[54px] rounded-full bg-[#E6F2EB] active:bg-[#D4E9DC] text-[#0B6B3A] font-display font-extrabold text-sm cursor-pointer disabled:opacity-60"
                >
                  Criar conta só com +244
                </button>
              </>
            ) : null}
          </div>

          {/* Footer links */}
          <div className="pt-5 flex items-center justify-center gap-4 text-xs font-semibold text-[#5A6056]">
            <button
              type="button"
              onClick={() => setUssdInfoOpen(true)}
              className="underline underline-offset-4 hover:text-[#131711] cursor-pointer"
            >
              Usar sem rede (*404#)
            </button>
            <span aria-hidden="true">•</span>
            <button
              type="button"
              onClick={() => {
                setGuideIdx(0);
                setStep('guide');
              }}
              className="underline underline-offset-4 hover:text-[#131711] cursor-pointer"
            >
              Como funciona
            </button>
          </div>
        </div>

        {/* Clean offline USSD info modal */}
        {ussdInfoOpen ? (
          <div
            className="fixed inset-0 z-50 bg-[#131711]/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Como usar sem rede"
          >
            <div className="w-full max-w-[420px] bg-[#F7F5EF] rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 animate-sheet-up space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-extrabold text-lg text-[#131711]">
                  Usar a KAIU sem rede
                </h3>
                <button
                  type="button"
                  onClick={() => setUssdInfoOpen(false)}
                  aria-label="Fechar"
                  className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-[#5A6056] leading-relaxed">
                Depois de abrires a tua conta pela primeira vez, podes carregar o{' '}
                <strong className="text-[#131711]">Bolso Offline</strong> e pagar ou usar o menu{' '}
                <strong className="text-[#0B6B3A]">*404#</strong> mesmo sem saldo de internet.
              </p>
              <button
                type="button"
                onClick={() => setUssdInfoOpen(false)}
                className="w-full min-h-[54px] rounded-full bg-[#0B6B3A] text-[#F7F5EF] font-display font-extrabold text-sm cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // Step: New Account Name
  if (step === 'name') {
    return (
      <div className="min-h-full bg-[#F7F5EF] flex flex-col justify-between p-6">
        <div>
          <div className="flex items-center justify-between mb-6">
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep('login');
              }}
              aria-label="Voltar"
              className="w-11 h-11 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center text-[#131711] cursor-pointer"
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
                <Wallet className="w-6 h-6" />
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
                className="w-full rounded-2xl bg-[#FFFFFF] border-2 border-[#0B6B3A] px-4 min-h-[58px] text-lg font-bold text-[#131711] outline-none"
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
            className="w-full min-h-[58px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 shadow-xs cursor-pointer"
          >
            <span>Escolher o meu PIN</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  // Step: Enter 4-digit PIN (Login or Create Account)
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
              setStep(accountExists ? 'login' : 'name');
            }}
            aria-label="Voltar"
            className="w-11 h-11 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center text-[#131711] cursor-pointer"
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
            : 'Da próxima vez que entrares na app só vais precisar deste PIN.'}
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

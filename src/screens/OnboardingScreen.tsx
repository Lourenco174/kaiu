import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Delete, Smartphone, WifiOff, Store, Check } from 'lucide-react';
import { KaiuLogo } from '../components/KaiuLogo';
import { extractLocalDigits, normalizeAngolanPhone } from '../utils/format';

interface OnboardingScreenProps {
  defaultName: string;
  defaultPhone: string;
  defaultPin: string;
  onComplete: (name: string, phone: string, pin: string) => void;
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
  defaultName,
  defaultPhone,
  defaultPin,
  onComplete,
}) => {
  // 0, 1, 2 = 3 slides; 3 = phone/name; 4 = 4-digit PIN
  const [step, setStep] = useState(0);
  const [name, setName] = useState(defaultName);
  const [phoneInput, setPhoneInput] = useState(extractLocalDigits(defaultPhone));
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleQuickEnter = () => {
    onComplete(defaultName, defaultPhone, defaultPin);
  };

  const handlePhoneContinue = () => {
    const digits = extractLocalDigits(phoneInput);
    if (digits.length < 9) {
      setError('Escreve os 9 números do teu telemóvel em Angola (ex: 923 000 000).');
      return;
    }
    if (!name.trim()) {
      setError('Escreve o teu nome para as pessoas saberem quem és.');
      return;
    }
    setError('');
    setStep(4);
  };

  const handlePinKey = (k: string) => {
    setError('');
    if (k === 'back') {
      setPin((prev) => prev.slice(0, -1));
      return;
    }
    if (pin.length >= 4) return;
    const next = pin + k;
    setPin(next);
    if (next.length === 4) {
      const formattedPhone = normalizeAngolanPhone(phoneInput);
      window.setTimeout(() => {
        onComplete(name.trim() || defaultName, formattedPhone || defaultPhone, next);
      }, 180);
    }
  };

  // Slides 1 to 3
  if (step < 3) {
    const slide = SLIDES[step];
    const SlideIcon = slide.icon;

    return (
      <div className="min-h-dvh sm:min-h-[780px] bg-[#F7F5EF] flex flex-col justify-between p-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <KaiuLogo variant="wordmark" size={34} />
          <button
            type="button"
            onClick={handleQuickEnter}
            className="text-sm font-semibold text-[#0B6B3A] px-3 py-2 rounded-xl hover:bg-[#E6F2EB] cursor-pointer"
          >
            Entrar já
          </button>
        </div>

        {/* Center visual & message */}
        <div className="my-auto py-6">
          {/* Custom warm flat illustration card */}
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

        {/* Progress dots + big CTA */}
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
              <span>{step === 2 ? 'Criar a minha conta' : 'Seguinte'}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 3: Phone & Name registration
  if (step === 3) {
    return (
      <div className="min-h-dvh sm:min-h-[780px] bg-[#F7F5EF] flex flex-col justify-between p-6">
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
            Registo rápido
          </span>
          <h1 className="font-display font-extrabold text-[26px] leading-tight text-[#131711]">
            Qual é o teu número de telemóvel?
          </h1>
          <p className="text-sm text-[#5A6056] mt-2">
            O teu número será a tua conta KAIU. Não precisas de IBAN nem conta no banco.
          </p>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="kaiu-phone" className="block text-sm font-bold text-[#131711] mb-2">
                Telemóvel (Angola)
              </label>
              <div className="flex items-center rounded-2xl bg-[#FFFFFF] border-2 border-[#0B6B3A] px-4 min-h-[60px]">
                <span className="font-display font-extrabold text-lg text-[#0B6B3A] pr-3 border-r border-[#E5DFD2]">
                  +244
                </span>
                <input
                  id="kaiu-phone"
                  type="tel"
                  inputMode="numeric"
                  value={phoneInput}
                  onChange={(e) => {
                    setError('');
                    setPhoneInput(extractLocalDigits(e.target.value));
                  }}
                  placeholder="923 000 000"
                  className="w-full pl-3 bg-transparent font-display font-extrabold text-xl text-[#131711] outline-none tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="kaiu-name" className="block text-sm font-bold text-[#131711] mb-2">
                O teu nome completo
              </label>
              <input
                id="kaiu-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setError('');
                  setName(e.target.value);
                }}
                placeholder="Ex: Miguel dos Santos"
                className="w-full rounded-2xl bg-[#FFFFFF] border border-[#D4CEBE] focus:border-[#0B6B3A] px-4 min-h-[58px] text-base font-semibold text-[#131711] outline-none"
              />
            </div>

            {error ? (
              <div className="rounded-2xl bg-[#FDECE9] border border-[#C83E2B]/30 px-4 py-3 text-sm font-semibold text-[#C83E2B]">
                {error}
              </div>
            ) : null}
          </div>
        </div>

        <div className="space-y-3 pt-6">
          <button
            type="button"
            onClick={handlePhoneContinue}
            className="w-full min-h-[58px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-lg flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <span>Escolher o meu PIN</span>
            <ArrowRight className="w-5 h-5" />
          </button>
          <p className="text-xs text-center text-[#5A6056]">
            Protótipo com saldo de exemplo de 84.500 Kz já carregado.
          </p>
        </div>
      </div>
    );
  }

  // Step 4: Create 4-digit PIN
  return (
    <div className="min-h-dvh sm:min-h-[780px] bg-[#F7F5EF] flex flex-col justify-between p-6">
      <div>
        <div className="flex items-center justify-between mb-5">
          <button
            type="button"
            onClick={() => {
              setPin('');
              setStep(3);
            }}
            aria-label="Voltar"
            className="w-11 h-11 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center text-[#131711] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-[#0B6B3A]">
            Último passo
          </span>
          <div className="w-11" />
        </div>

        <h1 className="font-display font-extrabold text-[26px] leading-tight text-[#131711] text-center">
          Cria o teu PIN de 4 números
        </h1>
        <p className="text-sm text-[#5A6056] text-center mt-2">
          Vais usar este PIN para confirmar envios e levantamentos.
        </p>

        {/* PIN boxes */}
        <div className="flex items-center justify-center gap-4 mt-7 mb-3">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <div
                key={idx}
                className={`w-14 h-14 rounded-2xl border-2 flex items-center justify-center transition-all ${
                  filled
                    ? 'border-[#0B6B3A] bg-[#0B6B3A]'
                    : 'border-[#D4CEBE] bg-[#FFFFFF]'
                }`}
              >
                {filled ? <span className="w-4 h-4 rounded-full bg-[#FFC531]" /> : null}
              </div>
            );
          })}
        </div>

        <p className="text-xs text-center text-[#5A6056]">
          Sugestão rápida para testar: <strong className="text-[#131711]">1 2 3 4</strong>
        </p>
      </div>

      {/* Big tactile keypad */}
      <div className="space-y-3 pt-4">
        <div className="grid grid-cols-3 gap-3">
          {PAD_KEYS.map((key, idx) => {
            if (key === '') return <div key={`sp-${idx}`} />;
            if (key === 'back') {
              return (
                <button
                  key="back"
                  type="button"
                  onClick={() => handlePinKey('back')}
                  aria-label="Apagar"
                  className="min-h-[60px] rounded-2xl bg-[#EAE5D9] active:bg-[#DDD6C6] flex items-center justify-center text-[#131711] cursor-pointer"
                >
                  <Delete className="w-6 h-6" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                onClick={() => handlePinKey(key)}
                className="min-h-[60px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] active:bg-[#E6F2EB] font-display font-extrabold text-2xl text-[#131711] cursor-pointer"
              >
                {key}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleQuickEnter}
          className="w-full py-2.5 text-sm font-semibold text-[#0B6B3A] cursor-pointer"
        >
          Usar PIN 1234 e entrar agora
        </button>
      </div>
    </div>
  );
};

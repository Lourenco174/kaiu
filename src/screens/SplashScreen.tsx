import React, { useEffect } from 'react';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  useEffect(() => {
    const timer = window.setTimeout(onFinish, 1900);
    return () => window.clearTimeout(timer);
  }, [onFinish]);

  return (
    <button
      type="button"
      onClick={onFinish}
      aria-label="Entrar na KAIU"
      className="w-full min-h-dvh sm:min-h-[780px] bg-[#0B6B3A] text-[#F7F5EF] flex flex-col items-center justify-between px-8 py-14 text-center cursor-pointer border-0"
    >
      <div className="h-6" />

      <div className="flex flex-col items-center">
        {/* Animated geometric KAIU icon */}
        <div className="relative w-32 h-32 rounded-[30px] bg-[#08502B] shadow-2xl border border-[#F7F5EF]/15 flex items-center justify-center mb-6">
          <div className="animate-coin-drop absolute top-[24px] left-[43px] w-[15px] h-[15px] rounded-full bg-[#FFC531]" />
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 1024 1024"
            width="128"
            height="128"
            aria-hidden="true"
            className="block"
          >
            <g
              fill="none"
              stroke="#F7F5EF"
              strokeWidth="114"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M286 384V776" />
              <path d="M286 618L520 384" />
              <path d="M375 529L582 776L770 588" />
            </g>
          </svg>
        </div>

        <h1 className="animate-kaiu-pop font-display font-extrabold text-5xl tracking-tight text-[#F7F5EF]">
          KAIU
        </h1>
        <p className="mt-3 text-xl font-bold text-[#FFC531]">Mandou, KAIU.</p>
        <p className="mt-2 text-sm text-[#F7F5EF]/80 max-w-[260px]">
          A tua carteira digital em Kwanzas. Sem banco e sem internet.
        </p>
      </div>

      <div className="flex flex-col items-center gap-3 w-full max-w-[240px]">
        <div className="w-full h-1.5 rounded-full bg-[#08502B] overflow-hidden">
          <div className="h-full bg-[#FFC531] rounded-full w-2/3 animate-pulse" />
        </div>
        <span className="text-xs font-medium text-[#F7F5EF]/75">
          Toca no ecrã para avançar
        </span>
      </div>
    </button>
  );
};

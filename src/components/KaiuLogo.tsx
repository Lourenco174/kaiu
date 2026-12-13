import React from 'react';

interface KaiuLogoProps {
  variant?: 'icon' | 'wordmark';
  size?: number;
  wordmarkTone?: 'dark' | 'light';
  invertedIcon?: boolean;
  className?: string;
}

export const KaiuLogo: React.FC<KaiuLogoProps> = ({
  variant = 'icon',
  size = 44,
  wordmarkTone = 'dark',
  invertedIcon = false,
  className = '',
}) => {
  const bgFill = invertedIcon ? '#08502B' : '#0B6B3A';

  const iconSvg = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1024 1024"
      width={size}
      height={size}
      role="img"
      aria-label="KAIU"
      className="shrink-0 block"
    >
      <rect width="1024" height="1024" rx="228" fill={bgFill} />
      <circle cx="403" cy="250" r="60" fill="#FFC531" />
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
  );

  if (variant === 'icon') {
    return <span className={`inline-flex items-center ${className}`}>{iconSvg}</span>;
  }

  const textColor = wordmarkTone === 'light' ? 'text-[#F7F5EF]' : 'text-[#131711]';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {iconSvg}
      <span
        className={`font-display font-extrabold tracking-tight leading-none ${textColor}`}
        style={{ fontSize: Math.max(18, Math.round(size * 0.66)) }}
      >
        KAIU
      </span>
    </span>
  );
};

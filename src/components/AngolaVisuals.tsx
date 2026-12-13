import React from 'react';

export const AngolaFlag: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 16"
    width="24"
    height="16"
    aria-hidden="true"
    className={`rounded-[3px] shrink-0 block ${className}`}
  >
    <rect width="24" height="8" fill="#CC092F" />
    <rect y="8" width="24" height="8" fill="#131711" />
    <path
      d="M12 4.3a3.7 3.7 0 1 1-1.9 6.87"
      fill="none"
      stroke="#FFC531"
      strokeWidth="1.35"
      strokeLinecap="round"
    />
    <path
      d="M9.7 9.9l4.5-3.3"
      stroke="#FFC531"
      strokeWidth="1.25"
      strokeLinecap="round"
    />
    <circle cx="11.4" cy="7.2" r="0.85" fill="#FFC531" />
  </svg>
);

export const MulembaPatternBg: React.FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className="absolute inset-0 w-full h-full opacity-35 pointer-events-none"
  >
    <defs>
      <pattern
        id="kaiu-geo-pattern"
        width="48"
        height="48"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M24 4L44 24L24 44L4 24Z"
          fill="none"
          stroke="#074B28"
          strokeWidth="2"
        />
        <path
          d="M24 13L35 24L24 35L13 24Z"
          fill="none"
          stroke="#074B28"
          strokeWidth="1.5"
        />
        <path
          d="M0 0L12 12M48 0L36 12M0 48L12 36M48 48L36 36"
          stroke="#074B28"
          strokeWidth="1.5"
        />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#kaiu-geo-pattern)" />
  </svg>
);

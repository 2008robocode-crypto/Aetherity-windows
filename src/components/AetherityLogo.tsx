import React from 'react';

interface Props {
  size?: number;
  className?: string;
  subtle?: boolean;
}

/**
 * Original Aetherity prism-orbit emblem rendered in crisp monochrome white/silver.
 */
export const AetherityLogo: React.FC<Props> = ({ size = 24, className = '', subtle = false }) => {
  const gradMain = React.useId();
  const gradFacet = React.useId();
  const gradRing = React.useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-label="Aetherity"
    >
      <defs>
        <linearGradient id={gradMain} x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={subtle ? 0.72 : 0.98} />
          <stop offset="55%" stopColor="#d4d4d8" stopOpacity={subtle ? 0.58 : 0.86} />
          <stop offset="100%" stopColor="#71717a" stopOpacity={subtle ? 0.4 : 0.75} />
        </linearGradient>
        <linearGradient id={gradFacet} x1="32" y1="8" x2="32" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={subtle ? 0.3 : 0.48} />
          <stop offset="100%" stopColor="#a1a1aa" stopOpacity={subtle ? 0.06 : 0.14} />
        </linearGradient>
        <linearGradient id={gradRing} x1="6" y1="32" x2="58" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity={subtle ? 0.4 : 0.78} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Tilted subtle ether orbit */}
      <ellipse
        cx="32"
        cy="32"
        rx="26"
        ry="9.5"
        transform="rotate(-24 32 32)"
        stroke={`url(#${gradRing})`}
        strokeWidth="1.8"
      />

      {/* Outer crisp diamond prism */}
      <path
        d="M32 6L52 32L32 58L12 32L32 6Z"
        fill={`url(#${gradMain})`}
        fillOpacity={subtle ? 0.16 : 0.2}
        stroke={`url(#${gradMain})`}
        strokeWidth="2.1"
        strokeLinejoin="round"
      />

      {/* Inner faceted chevron core */}
      <path
        d="M32 13L45 32L32 45L19 32L32 13Z"
        fill={`url(#${gradFacet})`}
      />

      {/* Crisp geometric center spark */}
      <path
        d="M32 21L35.2 28.8L43 32L35.2 35.2L32 43L28.8 35.2L21 32L28.8 28.8L32 21Z"
        fill="#ffffff"
        fillOpacity={subtle ? 0.85 : 0.98}
      />
    </svg>
  );
};

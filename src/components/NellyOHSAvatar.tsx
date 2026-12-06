import React, { useState, useEffect } from 'react';
import { getActiveTenant, subscribeTenantChange } from '../multiTenantConfig';

export interface NellyOHSAvatarProps {
  size?: 'sm' | 'md' | 'lg';
  isSpeaking?: boolean;
  accentColor?: string;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-6 h-6',
  md: 'w-11 h-11',
  lg: 'w-16 h-16',
};

/**
 * Reusable executive vector portrait of Nelly — Brown Male OHS Compliance Officer
 * in full forecourt PPE (white SANS/ANSI hard hat with shield emblem, safety glasses,
 * lime-yellow & silver reflective safety vest over navy shirt, and OHS clipboard).
 */
export const NellyOHSAvatar: React.FC<NellyOHSAvatarProps> = ({
  size = 'md',
  isSpeaking = false,
  accentColor,
  className = '',
}) => {
  const [tenantColor, setTenantColor] = useState<string>(() => getActiveTenant().primaryColor);

  useEffect(() => {
    const unsub = subscribeTenantChange((t) => setTenantColor(t.primaryColor));
    return () => unsub();
  }, []);

  const ringColor = accentColor || tenantColor || '#059669';
  const uid = React.useId().replace(/:/g, '');

  return (
    <span
      role="img"
      aria-label="Nelly OHS Compliance Officer Avatar"
      data-testid="nelly-ohs-avatar"
      data-speaking={isSpeaking ? 'true' : 'false'}
      className={`relative inline-flex items-center justify-center flex-shrink-0 rounded-full ${SIZE_CLASSES[size]} ${className}`}
      style={{
        boxShadow: isSpeaking
          ? '0 0 0 2px #10b981, 0 0 12px rgba(16, 185, 129, 0.65)'
          : `0 0 0 2px ${ringColor}`,
      }}
    >
      {isSpeaking && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full border-2 border-emerald-400 animate-ping opacity-75 pointer-events-none"
        />
      )}

      <svg
        viewBox="0 0 120 120"
        className="w-full h-full rounded-full overflow-hidden block"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id={`bg-${uid}`} cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#070d1e" />
          </radialGradient>
          <linearGradient id={`skin-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#9d6442" />
            <stop offset="100%" stopColor="#7c4b2e" />
          </linearGradient>
          <linearGradient id={`helmet-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
          <linearGradient id={`vest-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#bef264" />
            <stop offset="100%" stopColor="#84cc16" />
          </linearGradient>
          <clipPath id={`circle-${uid}`}>
            <circle cx="60" cy="60" r="58" />
          </clipPath>
        </defs>

        <g clipPath={`url(#circle-${uid})`}>
          {/* Backdrop */}
          <circle cx="60" cy="60" r="60" fill={`url(#bg-${uid})`} />
          <circle
            cx="60"
            cy="60"
            r="56"
            fill="none"
            stroke={isSpeaking ? '#10b981' : ringColor}
            strokeOpacity="0.45"
            strokeWidth="2"
          />

          {/* Dark Navy Collared Work Shirt & Shoulders */}
          <path d="M14 122 C16 90 32 80 60 80 C88 80 104 90 106 122 Z" fill="#0f2544" />
          {/* Shirt Collar */}
          <polygon points="46,82 60,96 74,82 67,78 53,78" fill="#1e3a6d" />
          <polygon points="51,81 60,93 69,81" fill="#0b1730" />

          {/* High-Visibility Lime-Yellow Safety Vest */}
          <path
            d="M20 122 L27 86 C34 82 44 80 49 80 L55 122 Z"
            fill={`url(#vest-${uid})`}
          />
          <path
            d="M100 122 L93 86 C86 82 76 80 71 80 L65 122 Z"
            fill={`url(#vest-${uid})`}
          />
          {/* Reflective Silver Vest Stripes (Vertical + Horizontal) */}
          <rect x="33" y="83" width="7" height="39" fill="#e2e8f0" opacity="0.92" />
          <rect x="80" y="83" width="7" height="39" fill="#e2e8f0" opacity="0.92" />
          <rect x="22" y="104" width="29" height="6" fill="#f8fafc" opacity="0.95" />
          <rect x="69" y="104" width="29" height="6" fill="#f8fafc" opacity="0.95" />

          {/* Neck */}
          <rect x="51" y="69" width="18" height="16" rx="6" fill="#7c4b2e" />
          <path d="M51 74 Q60 79 69 74 L69 69 L51 69 Z" fill="#5c361f" opacity="0.55" />

          {/* Ears */}
          <ellipse cx="38" cy="54" rx="4" ry="7" fill="#7c4b2e" />
          <ellipse cx="82" cy="54" rx="4" ry="7" fill="#7c4b2e" />

          {/* Head / Face */}
          <path
            d="M40 43 C40 28 80 28 80 43 L80 57 C80 71 70 78 60 78 C50 78 40 71 40 57 Z"
            fill={`url(#skin-${uid})`}
          />

          {/* Short Dark Hair + Silver Temple Highlights */}
          <path
            d="M39 45 C39 32 48 25 60 25 C72 25 81 32 81 45 L79 47 C77 38 70 35 60 35 C50 35 43 38 41 47 Z"
            fill="#1f2937"
          />
          <path d="M40 45 L43 45 L42 52 L39 50 Z" fill="#94a3b8" />
          <path d="M80 45 L77 45 L78 52 L81 50 Z" fill="#94a3b8" />

          {/* Groomed Beard & Moustache (Late 40s / Early 50s Executive) */}
          <path
            d="M41 56 C41 68 49 78 60 78 C71 78 79 68 79 56 L77 56 C76 64 70 69 60 69 C50 69 44 64 43 56 Z"
            fill="#1f2937"
            opacity="0.92"
          />
          {/* Subtle silver flecks in beard */}
          <path d="M47 68 Q60 75 73 68" stroke="#94a3b8" strokeWidth="1" fill="none" opacity="0.55" />
          {/* Moustache */}
          <path d="M51 63 Q60 60 69 63 Q65 66 60 65 Q55 66 51 63 Z" fill="#1f2937" />
          {/* Confident Smile */}
          <path d="M54 66 Q60 70 66 66" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="round" fill="none" />

          {/* Eyebrows & Eyes */}
          <path d="M45 47 Q50 45 55 47" stroke="#1f2937" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M65 47 Q70 45 75 47" stroke="#1f2937" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <circle cx="50" cy="52" r="2.2" fill="#0f172a" />
          <circle cx="70" cy="52" r="2.2" fill="#0f172a" />
          <circle cx="50.7" cy="51.3" r="0.7" fill="#ffffff" />
          <circle cx="70.7" cy="51.3" r="0.7" fill="#ffffff" />

          {/* Nose */}
          <path d="M60 51 L58 59 L62 60" stroke="#5c361f" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />

          {/* Clear Forecourt Safety Glasses */}
          <rect
            x="42"
            y="47"
            width="15"
            height="10"
            rx="3"
            fill="#bae6fd"
            fillOpacity="0.18"
            stroke="#cbd5e1"
            strokeWidth="1.6"
          />
          <rect
            x="63"
            y="47"
            width="15"
            height="10"
            rx="3"
            fill="#bae6fd"
            fillOpacity="0.18"
            stroke="#cbd5e1"
            strokeWidth="1.6"
          />
          <line x1="57" y1="51" x2="63" y2="51" stroke="#cbd5e1" strokeWidth="1.6" />
          <line x1="39" y1="51" x2="42" y2="51" stroke="#cbd5e1" strokeWidth="1.4" />
          <line x1="78" y1="51" x2="81" y2="51" stroke="#cbd5e1" strokeWidth="1.4" />
          {/* Lens sheen */}
          <line x1="45" y1="49" x2="49" y2="54" stroke="#ffffff" strokeWidth="1" opacity="0.55" />
          <line x1="66" y1="49" x2="70" y2="54" stroke="#ffffff" strokeWidth="1" opacity="0.55" />

          {/* White ANSI/SANS Safety Hard Hat */}
          <path
            d="M34 38 C34 18 46 12 60 12 C74 12 86 18 86 38 Z"
            fill={`url(#helmet-${uid})`}
            stroke="#94a3b8"
            strokeWidth="1"
          />
          {/* Hard Hat Crown Ridge */}
          <path d="M56 12 L64 12 L63 34 L57 34 Z" fill="#e2e8f0" />
          {/* Hard Hat Brim */}
          <path d="M30 37 Q60 33 90 37 Q91 41 88 41 Q60 37 32 41 Q29 41 30 37 Z" fill="#f8fafc" stroke="#94a3b8" strokeWidth="0.9" />
          {/* ErgoSafe / OHS Shield Emblem on Hard Hat */}
          <path
            d="M55 21 L60 19 L65 21 L65 27 C65 30 60 32 60 32 C60 32 55 30 55 27 Z"
            fill="#059669"
            stroke="#f59e0b"
            strokeWidth="1"
          />
          <path
            d="M57.5 25.5 L59.5 27.5 L62.8 23.8"
            stroke="#ffffff"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />

          {/* Statutory OHS Compliance Clipboard (Lower-Right Foreground) */}
          <g transform="translate(74, 83) rotate(-6)">
            <rect x="0" y="3" width="28" height="34" rx="3" fill="#475569" stroke="#cbd5e1" strokeWidth="1" />
            <rect x="3" y="7" width="22" height="27" rx="1.5" fill="#f8fafc" />
            <rect x="8" y="0" width="12" height="6" rx="1.5" fill="#94a3b8" />
            <line x1="6" y1="12" x2="21" y2="12" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="6" y1="16" x2="18" y2="16" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="14" cy="24" r="5.5" fill="#10b981" />
            <path
              d="M11.5 24 L13.3 26 L16.8 22"
              stroke="#ffffff"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </g>
        </g>
      </svg>

      {isSpeaking && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-slate-950"
        />
      )}
    </span>
  );
};


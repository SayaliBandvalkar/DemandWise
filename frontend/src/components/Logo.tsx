import React from 'react';

/**
 * DemandWise brand mark: a "D" outline holding three rising bars.
 * Drawn on a 64×64 grid; keep in sync with public/favicon.svg and
 * scripts/make_favicon.py.
 */
export const LogoMark: React.FC<{ size?: number; className?: string; title?: string }> = ({
  size = 32,
  className = '',
  title,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    className={className}
    role={title ? 'img' : undefined}
    aria-label={title}
    aria-hidden={title ? undefined : true}
  >
    <rect x="1" y="1" width="62" height="62" rx="16" fill="#3F5245" stroke="#F3EFE7" strokeOpacity="0.22" strokeWidth="1.5" />
    {/* glossy top highlight */}
    <path d="M17 3.6H47" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="1.4" strokeLinecap="round" />
    <path
      d="M19 15.5H31C40.11 15.5 47.5 22.89 47.5 32S40.11 48.5 31 48.5H19V15.5Z"
      stroke="#F3EFE7"
      strokeWidth="3"
      strokeLinejoin="round"
    />
    <rect x="24" y="35" width="4" height="8" rx="1" fill="#C0714F" />
    <rect x="30.5" y="30" width="4" height="13" rx="1" fill="#D38B69" />
    <rect x="37" y="24" width="4" height="19" rx="1" fill="#E8A98B" />
  </svg>
);

/**
 * Mark + "DemandWise" wordmark (serif, with "Wise" in terracotta italic).
 * Use variant="onDark" on the deep-sage sidebar.
 */
export const Logo: React.FC<{ size?: number; className?: string; variant?: 'onLight' | 'onDark' }> = ({
  size = 34,
  className = '',
  variant = 'onLight',
}) => (
  <div className={`flex items-center gap-3 select-none ${className}`} aria-label="DemandWise">
    <LogoMark size={size} />
    <span
      className={`font-serif text-[21px] leading-none tracking-tight ${variant === 'onDark' ? 'text-nav-fg' : 'text-fg'}`}
    >
      Demand<span className={`italic -ml-[0.08em] ${variant === 'onDark' ? 'text-nav-accent' : 'text-accent'}`}>Wise</span>
    </span>
  </div>
);

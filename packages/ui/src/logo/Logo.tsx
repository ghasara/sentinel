/**
 * Sentinel logo. See docs/brand.md §5 for the definitive SVG and variants.
 *
 * Usage:
 *   `<Logo />` — horizontal, default
 *   `<Logo variant="stacked" />`
 *   `<Logo variant="mark" size={24} />`
 *
 * Colors inherit from `currentColor` — set via CSS `color` or `className`.
 */

import * as React from 'react';

type Variant = 'horizontal' | 'stacked' | 'mark';

export function Logo({
  variant = 'horizontal',
  size,
  className,
  ...rest
}: {
  variant?: Variant;
  size?: number;
  className?: string;
} & React.SVGAttributes<SVGSVGElement>) {
  if (variant === 'mark') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width={size ?? 24}
        height={size ?? 24}
        className={className}
        aria-label="Sentinel"
        {...rest}
      >
        <path
          d="M4 3 L20 3 Q20 3 20 5 L20 13 Q20 18 12 21 Q4 18 4 13 L4 5 Q4 3 4 3 Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <rect
          x="9"
          y="8.5"
          width="6"
          height="4"
          rx="0.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (variant === 'stacked') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 60 64"
        width={size ?? 60}
        height={((size ?? 60) / 60) * 64}
        className={className}
        aria-label="Sentinel"
        {...rest}
      >
        <g transform="translate(18,2)">
          <path
            d="M4 3 L20 3 Q20 3 20 5 L20 13 Q20 18 12 21 Q4 18 4 13 L4 5 Q4 3 4 3 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <rect
            x="9"
            y="8.5"
            width="6"
            height="4"
            rx="0.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </g>
        <text
          x="30"
          y="50"
          textAnchor="middle"
          fontFamily="Inter, system-ui, -apple-system, sans-serif"
          fontSize="14"
          fontWeight="600"
          letterSpacing="-0.12"
          fill="currentColor"
        >
          Sentinel
        </text>
      </svg>
    );
  }

  // horizontal (default)
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 140 28"
      width={size ?? 140}
      height={((size ?? 140) / 140) * 28}
      className={className}
      aria-label="Sentinel"
      {...rest}
    >
      <g transform="translate(2,2)">
        <path
          d="M4 3 L20 3 Q20 3 20 5 L20 13 Q20 18 12 21 Q4 18 4 13 L4 5 Q4 3 4 3 Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <rect
          x="9"
          y="8.5"
          width="6"
          height="4"
          rx="0.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </g>
      <text
        x="36"
        y="20"
        fontFamily="Inter, system-ui, -apple-system, sans-serif"
        fontSize="18"
        fontWeight="600"
        letterSpacing="-0.18"
        fill="currentColor"
      >
        Sentinel
      </text>
    </svg>
  );
}

import React, { useId } from 'react';
import { cn } from '../lib/utils';

export function NexusLogo({ className = "w-10 h-10" }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const outerBevelId = `np-outer-${uid}`;
  const innerLineId = `np-inner-${uid}`;
  const lettersId = `np-letters-${uid}`;

  return (
    <div className={cn("relative shrink-0 flex items-center justify-center group select-none", className)}>
      <svg
        viewBox="0 0 180 180"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Nexus Private"
        className="w-full h-full filter drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-transform duration-300 group-hover:scale-105"
      >
        <defs>
          <linearGradient id={outerBevelId} x1="22" y1="16" x2="158" y2="164" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="32%" stopColor="#E6E8ED" />
            <stop offset="68%" stopColor="#B4B9C4" />
            <stop offset="100%" stopColor="#8E94A0" />
          </linearGradient>
          <linearGradient id={innerLineId} x1="34" y1="26" x2="146" y2="154" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B3E46" />
            <stop offset="50%" stopColor="#26282E" />
            <stop offset="100%" stopColor="#1B1D21" />
          </linearGradient>
          <linearGradient id={lettersId} x1="90" y1="70" x2="90" y2="110" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="48%" stopColor="#EEF0F4" />
            <stop offset="80%" stopColor="#CFD4DC" />
            <stop offset="100%" stopColor="#B6BCC7" />
          </linearGradient>
        </defs>

        {/* Crisp outer hairline so the bright silver rim remains defined on light/white printouts */}
        <polygon
          points="90,9.5 159.7,49.75 159.7,130.25 90,170.5 20.3,130.25 20.3,49.75"
          fill="#020203"
          stroke="#3E4149"
          strokeWidth="1"
          strokeLinejoin="miter"
        />

        {/* Outer Metallic Silver-White Hexagon Frame */}
        <polygon
          points="90,13 156.68,51.5 156.68,128.5 90,167 23.32,128.5 23.32,51.5"
          fill="#020203"
          stroke={`url(#${outerBevelId})`}
          strokeWidth="5.4"
          strokeLinejoin="miter"
        />

        {/* Subtle Inner Dark-Silver Hairline Hexagon */}
        <polygon
          points="90,26.5 144.99,58.25 144.99,121.75 90,153.5 35.01,121.75 35.01,58.25"
          fill="none"
          stroke={`url(#${innerLineId})`}
          strokeWidth="1.5"
          strokeLinejoin="miter"
        />

        {/* Compact Bold Geometric Sans-Serif NP Monogram */}
        <g>
          <path
            d="M57.5 70.5 H65.3 L80.2 96.2 V70.5 H88 V109.5 H80.2 L65.3 83.8 V109.5 H57.5 Z"
            fill={`url(#${lettersId})`}
          />
          <path
            d="M95.5 70.5 H110 A12.5 12.5 0 0 1 110 95.5 H103.3 V109.5 H95.5 Z M103.3 77.5 V88.5 H109.5 A5.5 5.5 0 0 0 109.5 77.5 Z"
            fill={`url(#${lettersId})`}
            fillRule="evenodd"
          />
        </g>
      </svg>
    </div>
  );
}

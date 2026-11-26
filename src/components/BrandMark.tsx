import React from 'react';

interface BrandMarkProps {
  className?: string;
  animate?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'w-4 h-4', animate = false }) => {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} ${animate ? 'animate-pulse' : ''}`}
      aria-hidden="true"
    >
      {/* Expanding 4K upscale corner brackets */}
      <path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9" />
      <path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9" />
      <path d="M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15" />
      <path d="M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" />
      {/* Source pixel block & diagonal super-resolution vector */}
      <rect x="7.5" y="12.5" width="4" height="4" rx="0.8" fill="currentColor" stroke="none" opacity="0.45" />
      <path d="M12.5 11.5L16.5 7.5" />
      <path d="M13 7.5h3.5V11" />
    </svg>
  );
};

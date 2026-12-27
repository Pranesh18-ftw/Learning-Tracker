import React from 'react';

export default function ProgressCheck({ size = 20 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path className="draw-check" d="M4 12l5 5L20 6" />
    </svg>
  );
}

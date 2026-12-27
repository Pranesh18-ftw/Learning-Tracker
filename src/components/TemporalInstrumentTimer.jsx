/**
 * TemporalInstrumentTimer.jsx
 *
 * Cinematic Temporal Instrument Timer for Focus Space (Phase 5.A)
 *
 * Architecture (5 Distinct Physical Layers):
 * 1. Deep Recessed Outer Bezel: Machined dark casing with radial calibration ticks (0–60m).
 * 2. Concentric Chrono Ring: Brushed metallic orbital ring showing exact progress arc.
 * 3. Core Recessed Dial: Monospaced digital readout, state readout, and micro-texture.
 * 4. Sweeping Precision Needle: Physical indicator hand tracking elapsed time.
 * 5. Directional Glass Lens Arc: Top-left specular glare reflection giving convex lens depth.
 *
 * Driven 100% by the real wall-clock Focus timer; zero artificial clock drift.
 */

import React, { useMemo, useId } from 'react';
import { isReducedMotion } from '../utils/motionTokens';

export default function TemporalInstrumentTimer({
  timeLeftSeconds,
  remainingSeconds,
  targetMinutes,
  durationSeconds,
  isPaused,
  isRunning,
  status = 'ready',
  label = 'Focus timer',
  className = ''
}) {
  const id = useId();
  const dialFillId = `${id}-dial-fill`;
  const progressGradId = `${id}-progress`;
  const reducedMotion = isReducedMotion();

  // Harmonize props from both codebase conventions and starter kit conventions
  const effectiveTargetMinutes = targetMinutes !== undefined
    ? targetMinutes
    : (durationSeconds !== undefined ? Math.max(1, Math.round(durationSeconds / 60)) : 25);

  const effectiveDuration = durationSeconds !== undefined
    ? Math.max(1, Number(durationSeconds) || 1)
    : Math.max(1, Number(effectiveTargetMinutes) * 60 || 1);

  const effectiveRemaining = remainingSeconds !== undefined
    ? Math.max(0, Math.floor(Number(remainingSeconds) || 0))
    : (timeLeftSeconds !== undefined ? Math.max(0, Math.floor(Number(timeLeftSeconds) || 0)) : 1500);

  const effectivePaused = isPaused !== undefined
    ? isPaused
    : (isRunning !== undefined ? !isRunning : false);

  const progressRatio = Math.max(0, Math.min(1, 1 - (effectiveRemaining / effectiveDuration)));

  // Calculate needle and orbital rotation angles (0 to 360 deg)
  const needleAngle = progressRatio * 360;

  // Format MM:SS
  const mins = Math.floor(effectiveRemaining / 60);
  const secs = effectiveRemaining % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  // SVG dimensions
  const size = 260;
  const center = size / 2;
  const radius = 100;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressRatio);

  // Generate 60 radial tick marks
  const tickMarks = useMemo(() => {
    const marks = [];
    for (let i = 0; i < 60; i++) {
      const angle = (i * 6 * Math.PI) / 180;
      const isMajor = i % 5 === 0;
      const isQuarter = i % 15 === 0;
      const len = isQuarter ? 10 : isMajor ? 6 : 3;
      const outerR = radius + 14;
      const innerR = outerR - len;

      const x1 = center + innerR * Math.cos(angle);
      const y1 = center + innerR * Math.sin(angle);
      const x2 = center + outerR * Math.cos(angle);
      const y2 = center + outerR * Math.sin(angle);

      marks.push({
        id: i,
        x1,
        y1,
        x2,
        y2,
        isMajor,
        isQuarter
      });
    }
    return marks;
  }, [center, radius]);

  const stateLabel = effectivePaused
    ? 'Paused'
    : status === 'running' || isRunning
      ? 'Focusing'
      : 'Ready';

  return (
    <div
      className={`relative flex flex-col items-center justify-center select-none ${className}`}
      style={{ perspective: 1000 }}
      role="region"
      aria-label={label}
    >
      {/* ── 2.5D RECESSED CASING & INSTRUMENT HOUSING ── */}
      <div
        aria-hidden="true"
        className="relative w-[min(62vw,28vh,17rem)] aspect-square rounded-full flex items-center justify-center p-3 transition-transform duration-300"
        style={{
          background: 'radial-gradient(circle at 35% 25%, #262320 0%, #141210 70%, #0a0908 100%)',
          boxShadow: `
            0 20px 50px -10px rgba(0, 0, 0, 0.8),
            0 8px 20px -5px rgba(0, 0, 0, 0.6),
            inset 0 3px 6px rgba(255, 255, 255, 0.12),
            inset 0 -4px 10px rgba(0, 0, 0, 0.9)
          `,
          border: '3px solid #38332E',
          transform: effectivePaused ? 'scale(0.985) translateZ(-8px)' : 'scale(1) translateZ(0)'
        }}
      >
        {/* Layer 1: Radial Calibration Dial SVG */}
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          <defs>
            <radialGradient id={dialFillId} cx="35%" cy="25%" r="80%">
              <stop offset="0%" stopColor="#1E293B" stopOpacity="0.4" />
              <stop offset="70%" stopColor="#0F172A" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#0B0D12" stopOpacity="1" />
            </radialGradient>
            <linearGradient id={progressGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={effectivePaused ? '#64748B' : '#38BDF8'} />
              <stop offset="100%" stopColor={effectivePaused ? '#475569' : '#FFFFFF'} />
            </linearGradient>
          </defs>

          {/* Subtle outer metallic rim */}
          <circle
            cx={center}
            cy={center}
            r={radius + 18}
            fill="none"
            stroke="rgba(255, 255, 255, 0.1)"
            strokeWidth="1.5"
          />

          {/* 60 Minute Tick Marks */}
          {tickMarks.map((tick) => (
            <line
              key={tick.id}
              x1={tick.x1}
              y1={tick.y1}
              x2={tick.x2}
              y2={tick.y2}
              stroke={tick.isQuarter ? '#FFFFFF' : tick.isMajor ? '#94A3B8' : '#334155'}
              strokeWidth={tick.isQuarter ? 2 : tick.isMajor ? 1.5 : 1}
              strokeLinecap="round"
            />
          ))}

          {/* Background Groove Track */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="#0F172A"
            strokeWidth="8"
            className="drop-shadow-xs"
          />

          {/* Layer 2: Illuminated Progress Arc */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={`url(#${progressGradId})`}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            transform={`rotate(-90 ${center} ${center})`}
            className="transition-all duration-500 ease-linear"
            style={{
              filter: effectivePaused ? 'none' : 'drop-shadow(0 0 8px rgba(255, 255, 255, 0.6))'
            }}
          />

          {/* Inner Recessed Stepped Bezel */}
          <circle
            cx={center}
            cy={center}
            r={radius - 12}
            fill={`url(#${dialFillId})`}
            stroke="rgba(255, 255, 255, 0.08)"
            strokeWidth="2"
          />
          <circle
            cx={center}
            cy={center}
            r={radius - 24}
            fill="none"
            stroke="rgba(255, 255, 255, 0.04)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {/* Layer 4: Sweeping Needle Indicator */}
          {!reducedMotion && (
            <g
              transform={`rotate(${needleAngle - 90} ${center} ${center})`}
              className="transition-transform duration-500 ease-linear"
            >
              {/* Counter-weight teardrop */}
              <circle cx={center - 18} cy={center} r="4" fill="#64748B" />
              {/* Needle Body */}
              <line
                x1={center - 18}
                y1={center}
                x2={center + radius - 4}
                y2={center}
                stroke={effectivePaused ? '#64748B' : '#FFFFFF'}
                strokeWidth="2.5"
                strokeLinecap="round"
                className="drop-shadow-sm"
              />
              {/* Illuminated Needle Tip */}
              <circle
                cx={center + radius - 4}
                cy={center}
                r="3"
                fill={effectivePaused ? '#A8A29E' : '#FEF3C7'}
              />
            </g>
          )}

          {/* Center Pivot Jewel / Screw */}
          <circle cx={center} cy={center} r="9" fill="#292524" stroke="#44403C" strokeWidth="1.5" />
          <circle cx={center} cy={center} r="4" fill={effectivePaused ? '#78716C' : '#df8759'} />
        </svg>

        {/* Layer 3: Central High-Legibility Chronometer Readout */}
        <div className="relative z-10 flex flex-col items-center justify-center text-center space-y-1">
          <span
            className="font-mono text-3xl sm:text-4xl font-extrabold tracking-tight text-warmwhite drop-shadow-md"
            style={{
              textShadow: effectivePaused ? 'none' : '0 0 12px rgba(223, 135, 89, 0.25)'
            }}
          >
            {formattedTime}
          </span>

          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-stone-400">
            {effectiveTargetMinutes} min session
          </span>
        </div>

        {/* Layer 5: Convex Glass Lens Specular Glare Arc */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.04) 30%, transparent 60%)',
            boxShadow: 'inset 0 1px 2px rgba(255, 255, 255, 0.2)'
          }}
          aria-hidden="true"
        />
      </div>

      {/* Temporal State Calibration Indicator */}
      <div className="mt-3 flex items-center gap-2">
        <span
          className={`w-2 h-2 rounded-full ${
            effectivePaused
              ? 'bg-stone-500'
              : status === 'running' || isRunning
                ? 'bg-amber-500'
                : 'bg-emerald-500'
          }`}
        />
        <span className="text-[11px] font-mono font-extrabold tracking-wider uppercase text-stone-400">
          {stateLabel}
        </span>
      </div>
    </div>
  );
}

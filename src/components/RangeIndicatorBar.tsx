'use client';

import { motion } from 'motion/react';
import type { TestStatus } from '@/types/report';

interface RangeIndicatorBarProps {
  value: string;
  referenceRange: string;
  status: TestStatus;
}

type ParsedRange =
  | {
      kind: 'two_sided';
      min: number;
      max: number;
      minLabel: string;
      maxLabel: string;
    }
  | {
      kind: 'upper_bound';
      bound: number;
      boundLabel: string;
    }
  | {
      kind: 'lower_bound';
      bound: number;
      boundLabel: string;
    };

interface TrackLayout {
  ariaLabel: string;
  dotPct: number;
  dotColor: string;
  segments: { className: string }[];
  labels: { text: string; positionClass: string }[];
}

function parseNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseReferenceRange(raw: string): ParsedRange | null {
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    lower === 'not specified' ||
    lower === 'range not supplied by report'
  ) {
    return null;
  }

  // Standard two-sided ranges: "12.0 - 16.0", "12.0–16.0", "12 to 16"
  const twoSidedMatch = trimmed.match(
    /^([+-]?\d[\d,]*(?:\.\d+)?)\s*(?:-|–|—|\bto\b)\s*([+-]?\d[\d,]*(?:\.\d+)?)(?:\s+[^\d\s].*)?$/i
  );
  if (twoSidedMatch) {
    const minLabel = twoSidedMatch[1].trim();
    const maxLabel = twoSidedMatch[2].trim();
    const min = parseNumber(minLabel);
    const max = parseNumber(maxLabel);

    if (min !== null && max !== null && min < max) {
      return { kind: 'two_sided', min, max, minLabel, maxLabel };
    }
    return null;
  }

  // One-sided upper bound: "< 200", "<= 200", "≤ 200"
  const upperMatch = trimmed.match(
    /^(?:<=|≤|<)\s*([+-]?\d[\d,]*(?:\.\d+)?)(?:\s+[^\d\s].*)?$/i
  );
  if (upperMatch) {
    const boundLabel = upperMatch[1].trim();
    const bound = parseNumber(boundLabel);
    if (bound !== null) {
      return { kind: 'upper_bound', bound, boundLabel };
    }
    return null;
  }

  // One-sided lower bound: "> 40", ">= 40", "≥ 40"
  const lowerMatch = trimmed.match(
    /^(?:>=|≥|>)\s*([+-]?\d[\d,]*(?:\.\d+)?)(?:\s+[^\d\s].*)?$/i
  );
  if (lowerMatch) {
    const boundLabel = lowerMatch[1].trim();
    const bound = parseNumber(boundLabel);
    if (bound !== null) {
      return { kind: 'lower_bound', bound, boundLabel };
    }
    return null;
  }

  return null;
}

function clampPercentage(pct: number): number {
  if (!Number.isFinite(pct)) return 50;
  return Math.min(96, Math.max(4, pct));
}

function getDotColorClass(status: TestStatus, isHighSide: boolean): string {
  if (status === 'in_range') {
    return 'bg-emerald-600';
  }
  if (status === 'out_of_range') {
    return isHighSide ? 'bg-amber-700' : 'bg-amber-600';
  }
  return 'bg-slate-500';
}

function buildTrackLayout(
  numericValue: number,
  parsedRange: ParsedRange,
  status: TestStatus,
  rawValue: string
): TrackLayout | null {
  if (parsedRange.kind === 'two_sided') {
    const { min, max, minLabel, maxLabel } = parsedRange;
    const width = max - min;
    if (!Number.isFinite(width) || width <= 0) {
      return null;
    }

    const dotPct = clampPercentage(25 + ((numericValue - min) / width) * 50);
    return {
      ariaLabel: `Range indicator: ${rawValue} within ${minLabel} to ${maxLabel}`,
      dotPct,
      dotColor: getDotColorClass(status, numericValue > max),
      segments: [
        { className: 'h-full w-1/4 rounded-l-full bg-[#F8D9A8]' },
        { className: 'h-full w-1/2 bg-[#9BD9B8]' },
        { className: 'h-full w-1/4 rounded-r-full bg-[#F4BDB8]' },
      ],
      labels: [
        { text: minLabel, positionClass: 'left-1/4' },
        { text: maxLabel, positionClass: 'left-3/4' },
      ],
    };
  }

  if (parsedRange.kind === 'upper_bound') {
    const { bound, boundLabel } = parsedRange;
    const span = bound > 0 ? bound : Math.max(Math.abs(bound), 10);
    const dotPct = clampPercentage(((numericValue - (bound - span)) / span) * 50);

    return {
      ariaLabel: `Range indicator: ${rawValue} compared to upper bound ${boundLabel}`,
      dotPct,
      dotColor: getDotColorClass(status, numericValue > bound),
      segments: [
        { className: 'h-full w-1/2 rounded-l-full bg-[#9BD9B8]' },
        { className: 'h-full w-1/2 rounded-r-full bg-[#F4BDB8]' },
      ],
      labels: [{ text: boundLabel, positionClass: 'left-1/2' }],
    };
  }

  const { bound, boundLabel } = parsedRange;
  const span = bound > 0 ? bound : Math.max(Math.abs(bound), 10);
  const dotPct = clampPercentage(50 + ((numericValue - bound) / span) * 50);

  return {
    ariaLabel: `Range indicator: ${rawValue} compared to lower bound ${boundLabel}`,
    dotPct,
    dotColor: getDotColorClass(status, false),
    segments: [
      { className: 'h-full w-1/2 rounded-l-full bg-[#F8D9A8]' },
      { className: 'h-full w-1/2 rounded-r-full bg-[#9BD9B8]' },
    ],
    labels: [{ text: boundLabel, positionClass: 'left-1/2' }],
  };
}

export function RangeIndicatorBar({
  value,
  referenceRange,
  status,
}: RangeIndicatorBarProps) {
  const numericValue = parseNumber(value);
  const parsedRange = parseReferenceRange(referenceRange);

  // Dashed neutral #CBD5E1 track with no marker dot for unprovided / qualitative values
  if (numericValue === null || parsedRange === null) {
    return (
      <div
        className="mt-2 w-36 sm:w-44"
        aria-label="Range indicator: range not supplied or qualitative value"
      >
        <div className="h-2 w-full rounded-full border border-dashed border-[#CBD5E1] bg-[#EBF1F6]/70 print:border print:border-slate-300" />
        <div className="mt-1 flex justify-between font-mono text-[10px] font-medium text-[#64748B]">
          <span>&ndash;</span>
          <span>&ndash;</span>
        </div>
      </div>
    );
  }

  const layout = buildTrackLayout(numericValue, parsedRange, status, value);
  if (!layout) {
    return null;
  }

  return (
    <div
      className="mt-2 w-36 sm:w-44"
      role="progressbar"
      aria-label={layout.ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(layout.dotPct)}
      aria-valuetext={`${value} (${layout.ariaLabel})`}
    >
      <div className="relative h-2 w-full rounded-full bg-[#ECE8DE] print:border print:border-slate-300">
        <div className="flex h-full w-full overflow-hidden rounded-full">
          {layout.segments.map((seg, idx) => (
            <div key={idx} className={seg.className} />
          ))}
        </div>

        <motion.span
          aria-hidden="true"
          initial={{ left: '4%' }}
          animate={{ left: `${layout.dotPct}%` }}
          transition={{ duration: 0.38, ease: 'easeOut' }}
          className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white shadow ${layout.dotColor}`}
        />
      </div>

      <div className="relative mt-1 h-3.5 font-mono text-[10px] font-medium tabular-nums text-[#5A6C6C]">
        {layout.labels.map((label, idx) => (
          <span
            key={idx}
            className={`absolute -translate-x-1/2 ${label.positionClass}`}
          >
            {label.text}
          </span>
        ))}
      </div>
    </div>
  );
}

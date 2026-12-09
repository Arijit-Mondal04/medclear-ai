'use client';

import { useState } from 'react';
import { FileText, MessageSquare } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SAMPLE_REPORT_HEADER } from '@/data/sampleReport';

interface PreviewRow {
  id: string;
  test: string;
  result: string;
  highlighted?: boolean;
  note: string;
}

const PREVIEW_ROWS: PreviewRow[] = [
  {
    id: 'hgb',
    test: 'Hemoglobin',
    result: '12.2 g/dL',
    highlighted: true,
    note: 'Hemoglobin helps carry oxygen.',
  },
  {
    id: 'wbc',
    test: 'White blood cells',
    result: '6.4 ×10³/µL',
    note: 'White blood cells are part of your immune system.',
  },
  {
    id: 'glucose',
    test: 'Glucose',
    result: '108 mg/dL',
    highlighted: true,
    note: 'Glucose measures blood sugar at the time of the test.',
  },
  {
    id: 'platelets',
    test: 'Platelets',
    result: '246 ×10³/µL',
    note: 'Platelets help your blood clot normally.',
  },
];

export function HeroSampleCard() {
  const [selectedId, setSelectedId] = useState<string>('hgb');
  const activeRow =
    PREVIEW_ROWS.find((row) => row.id === selectedId) ?? PREVIEW_ROWS[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl border border-white/15 bg-white p-6 text-[#102424] shadow-xl"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-widest text-[#5A6C6C]">
          <FileText className="h-3.5 w-3.5 shrink-0 text-[#133C3E]" aria-hidden="true" />
          {SAMPLE_REPORT_HEADER.reportTitle}
        </span>
        <span className="shrink-0 font-mono text-xs tabular-nums text-[#6B7B7B]">
          01 / 01
        </span>
      </div>

      <h2 className="mt-2 font-serif text-2xl font-normal tracking-tight text-[#102424]">
        Blood test results
      </h2>

      <div className="mt-4 flex items-center justify-between border-b border-[#E3DFD5] pb-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#6B7B7B]">
        <span>Test</span>
        <span>Result</span>
      </div>

      <div className="divide-y divide-[#EFECE4]" role="listbox" aria-label="Sample lab test preview">
        {PREVIEW_ROWS.map((row) => {
          const isSelected = row.id === selectedId;
          return (
            <button
              key={row.id}
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => setSelectedId(row.id)}
              className={`flex w-full items-center justify-between gap-3 px-2 py-2.5 text-left transition-colors duration-120 first:mt-0.5 ${
                isSelected
                  ? 'rounded-lg bg-[#F4F2EC]'
                  : 'hover:bg-[#FAF9F6]'
              }`}
            >
              <span className="flex items-center gap-2 text-sm font-medium text-[#102424]">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    isSelected ? 'bg-[#133C3E]' : 'bg-transparent'
                  }`}
                />
                {row.test}
              </span>

              <span
                className={`rounded-md px-2 py-0.5 font-mono text-xs tabular-nums ${
                  row.highlighted
                    ? 'bg-[#EAF77B] font-semibold text-[#102424]'
                    : 'font-medium text-[#102424]'
                }`}
              >
                {row.result}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 rounded-lg bg-[#E6F2F1] px-3 py-2 text-xs font-medium text-[#133C3E]">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeRow.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="flex items-center gap-2"
          >
            <MessageSquare
              className="h-3.5 w-3.5 shrink-0 text-[#133C3E]"
              aria-hidden="true"
            />
            <span>{activeRow.note}</span>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

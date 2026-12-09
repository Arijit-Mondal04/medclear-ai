'use client';

import { useState } from 'react';
import { Info } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface InfoTooltipProps {
  title: string;
  body: string;
}

export function InfoTooltip({ title, body }: InfoTooltipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="no-print relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`${title}: ${body}`}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((prev) => !prev)}
        className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full text-[#6B7B7B] transition-colors duration-120 hover:text-[#102424] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#133C3E]"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.span
            role="tooltip"
            initial={{ opacity: 0, y: 4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 2, scale: 0.97 }}
            transition={{ duration: 0.12 }}
            className="pointer-events-none absolute top-full left-1/2 z-50 mt-2 w-56 -translate-x-1/2 rounded-xl bg-[#102424] px-3 py-2.5 text-left font-sans text-xs font-normal normal-case tracking-normal text-white shadow-xl"
          >
            <span className="block font-semibold text-white">{title}</span>
            <span className="mt-0.5 block leading-relaxed text-[#CBD9D9]">
              {body}
            </span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

'use client';

import { ShieldCheck, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';

interface PrivacyNoticeBarProps {
  hasData: boolean;
  clearedNotice: boolean;
  onDeleteAllData: () => void;
}

export function PrivacyNoticeBar({
  hasData,
  clearedNotice,
  onDeleteAllData,
}: PrivacyNoticeBarProps) {
  return (
    <section
      aria-label="Privacy Notice and Data Controls"
      className="no-print rounded-2xl border border-[#E4E0D6] bg-[#FBFAF7] p-4 shadow-2xs sm:px-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DDE8E1] text-[#12403C]">
            <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#10201F]">
              Your report stays in this session
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#4A5957] sm:text-sm">
              Files are processed in memory. Nothing is saved to a server, disk,
              or database. Closing or clearing the session removes the data.
            </p>
            {clearedNotice && (
              <p
                role="status"
                aria-live="polite"
                className="mt-1.5 text-xs font-medium text-[#12403C]"
              >
                All uploaded files, entered values, and explanations have been
                cleared from this page.
              </p>
            )}
          </div>
        </div>

        <motion.button
          type="button"
          onClick={onDeleteAllData}
          disabled={!hasData}
          whileHover={hasData ? { y: -0.5 } : undefined}
          whileTap={hasData ? { y: 1, scale: 0.99 } : undefined}
          transition={{ duration: 0.15 }}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-[#FBFAF7] px-3.5 py-2 text-sm font-semibold text-rose-700 shadow-2xs transition-colors duration-150 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-not-allowed disabled:border-[#E4E0D6] disabled:bg-[#F1EEE5] disabled:text-[#8E9A97]"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Delete All Data
        </motion.button>
      </div>
    </section>
  );
}

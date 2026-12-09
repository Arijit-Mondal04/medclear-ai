'use client';

import { useState, type RefObject } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  ClipboardCopy,
  GitCompareArrows,
  Minus,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import { motion } from 'motion/react';
import { InfoTooltip } from '@/components/InfoTooltip';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { truncateForTts, useReadAloud } from '@/hooks/useReadAloud';
import { getLanguageOption, type SupportedLanguage } from '@/lib/languages';
import type {
  CompareDirection,
  ComparisonResponse,
  UnmatchedTest,
} from '@/types/report';

interface ComparisonDashboardProps {
  comparison: ComparisonResponse;
  comparisonLanguage: SupportedLanguage;
  audioCacheRef?: RefObject<Map<string, string>>;
}

function ChangeBadge({
  changeLabel,
  direction,
}: {
  changeLabel: string;
  direction: CompareDirection;
}) {
  if (direction === 'up') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#E8EEF5] px-2.5 py-1 text-xs font-semibold text-[#102424]">
        <ArrowUp className="h-3.5 w-3.5 text-[#133C3E]" aria-hidden="true" />
        <span className="font-mono tabular-nums">{changeLabel}</span>
      </span>
    );
  }

  if (direction === 'down') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#D8E6E0] px-2.5 py-1 text-xs font-semibold text-[#102424]">
        <ArrowDown className="h-3.5 w-3.5 text-[#133C3E]" aria-hidden="true" />
        <span className="font-mono tabular-nums">{changeLabel}</span>
      </span>
    );
  }

  if (direction === 'flat') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#F4F2EC] px-2.5 py-1 text-xs font-semibold text-[#4E6161]">
        <Minus className="h-3.5 w-3.5 text-[#5A6C6C]" aria-hidden="true" />
        <span>{changeLabel}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF1F6] px-2.5 py-1 text-xs font-medium text-[#475569]">
      <span>{changeLabel}</span>
    </span>
  );
}

function UnmatchedList({
  title,
  items,
}: {
  title: string;
  items: UnmatchedTest[];
}) {
  if (items.length === 0) return null;

  return (
    <div className="rounded-xl border border-[#E3DFD5] bg-white p-4">
      <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#5A6C6C]">
        {title}
      </h3>
      <ul className="mt-2.5 space-y-2 text-sm">
        {items.map((item, idx) => (
          <li
            key={`${item.name}-${idx}`}
            className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EFECE4] pb-2 last:border-b-0 last:pb-0"
          >
            <span className="font-medium text-[#102424]">{item.name}</span>
            <span className="font-mono text-xs tabular-nums text-[#4E6161]">
              {item.value}
              {item.unit && item.unit !== 'Not specified' ? ` ${item.unit}` : ''}
              {item.referenceRange && item.referenceRange !== 'Not specified'
                ? ` (Ref: ${item.referenceRange})`
                : ''}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ComparisonDashboard({
  comparison,
  comparisonLanguage,
  audioCacheRef,
}: ComparisonDashboardProps) {
  const [copiedQuestions, setCopiedQuestions] = useState(false);
  const langOption = getLanguageOption(comparisonLanguage);
  const { activeSection, activeStatus, toggle } = useReadAloud(
    comparison,
    langOption.locale,
    comparisonLanguage,
    audioCacheRef
  );

  const hasUnmatched =
    comparison.unmatchedEarlier.length > 0 ||
    comparison.unmatchedNewer.length > 0;

  async function handleCopyQuestions() {
    if (comparison.doctorQuestions.length === 0) return;
    const formatted = comparison.doctorQuestions
      .map((q, i) => `${i + 1}. ${q}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedQuestions(true);
      setTimeout(() => setCopiedQuestions(false), 2000);
    } catch {
      // Clipboard API unavailable in non-secure context; fail silently.
    }
  }

  const questionsSpeechText = truncateForTts(
    comparison.doctorQuestions.map((q, idx) => `${idx + 1}. ${q}`).join(' ')
  );

  return (
    <div className="space-y-6" aria-live="polite">
      {/* Matched Comparison Table */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        aria-label="Report Comparison Results"
        className="overflow-hidden rounded-2xl border border-[#E3DFD5] bg-[#FAF9F6] shadow-xs"
      >
        <div className="flex flex-col gap-2 border-b border-[#E3DFD5] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[#D8E6E0] p-2.5 text-[#133C3E]">
              <GitCompareArrows className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#5A6C6C]">
                Comparison Results
              </p>
              <h2 className="font-serif text-xl font-normal tracking-tight text-[#102424]">
                Report Comparison (
                <span className="font-mono text-base tabular-nums">
                  {comparison.earlierDate}
                </span>{' '}
                vs{' '}
                <span className="font-mono text-base tabular-nums">
                  {comparison.newerDate}
                </span>
                )
              </h2>
              <p className="text-xs text-[#4E6161] sm:text-sm">
                Showing tests matched by both test name (case-insensitive) and
                measurement unit.
              </p>
            </div>
          </div>
        </div>

        {comparison.matchedTests.length === 0 ? (
          <div className="p-6 text-center text-sm text-[#4E6161]">
            No tests matched across both reports with the same test name and
            measurement unit. Review the unmatched tests listed below.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E3DFD5] text-left">
              <thead className="bg-[#F4F2EC] font-mono text-[10px] font-semibold uppercase tracking-widest text-[#5A6C6C]">
                <tr>
                  <th scope="col" className="px-5 py-3.5 sm:px-6">
                    Test Name
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Earlier Value ({comparison.earlierDate})
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Newer Value ({comparison.newerDate})
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Unit
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    <span className="inline-flex items-center">
                      Reference Range
                      <InfoTooltip
                        title="Reference range"
                        body="The interval supplied by the lab, not a personal target."
                      />
                    </span>
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right sm:px-6">
                    <span className="inline-flex items-center justify-end">
                      Change
                      <InfoTooltip
                        title="Change between reports"
                        body="A neutral difference between the newer and earlier values."
                      />
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3DFD5] bg-white text-sm">
                {comparison.matchedTests.map((row, idx) => (
                  <motion.tr
                    key={`${row.name}-${idx}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: Math.min(idx * 0.045, 0.3),
                      duration: 0.22,
                    }}
                    className="transition-colors hover:bg-[#FAF9F6]"
                  >
                    <td className="px-5 py-3.5 font-semibold text-[#102424] sm:px-6">
                      {row.name}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono tabular-nums text-[#4E6161]">
                      {row.earlierValue}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono font-semibold tabular-nums text-[#102424]">
                      {row.newerValue}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#5A6C6C]">
                      {row.unit}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs tabular-nums text-[#4E6161] sm:text-sm">
                      {row.referenceRange}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right sm:px-6">
                      <ChangeBadge
                        changeLabel={row.changeLabel}
                        direction={row.direction}
                      />
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.section>

      {/* Unmatched Tests Listed Separately */}
      {hasUnmatched && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06, duration: 0.22 }}
          aria-label="Unmatched Tests"
          className="rounded-2xl border border-[#E3DFD5] bg-[#FAF9F6] p-6 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-[#EBF1F6] p-2 text-[#475569]">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-serif text-xl font-normal tracking-tight text-[#102424]">
                Unmatched Tests (Not Compared)
              </h2>
              <p className="mt-0.5 text-xs text-[#4E6161] sm:text-sm">
                These tests appeared in only one report or used a different
                measurement unit, so they are listed separately to avoid
                misleading comparisons.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <UnmatchedList
              title={`Only in Earlier Report (${comparison.earlierDate})`}
              items={comparison.unmatchedEarlier}
            />
            <UnmatchedList
              title={`Only in Newer Report (${comparison.newerDate})`}
              items={comparison.unmatchedNewer}
            />
          </div>
        </motion.section>
      )}

      {/* Neutral Questions for Your Doctor */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12, duration: 0.22 }}
        aria-label="Questions for Your Doctor"
        className="rounded-2xl border border-[#E3DFD5] bg-[#FAF9F6] p-6 shadow-xs"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[#D8E6E0] p-2.5 text-[#133C3E]">
              <Stethoscope className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-serif text-xl font-normal tracking-tight text-[#102424]">
                Questions for Your Doctor
              </h2>
              <p className="text-xs text-[#4E6161] sm:text-sm">
                Neutral questions based on the changes between your reports.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {comparison.doctorQuestions.length > 0 && (
              <ReadAloudButton
                size="sm"
                status={activeSection === 'questions' ? activeStatus : 'idle'}
                onClick={() => toggle('questions', questionsSpeechText)}
              />
            )}

            <motion.button
              type="button"
              onClick={handleCopyQuestions}
              whileTap={{ y: 1 }}
              transition={{ duration: 0.12 }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors duration-120 ${
                copiedQuestions
                  ? 'border-[#133C3E]/30 bg-[#E6F2F1] text-[#133C3E]'
                  : 'border-[#E3DFD5] bg-white text-[#102424] hover:bg-[#F4F2EC]'
              }`}
            >
              {copiedQuestions ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-[#133C3E]"
                    aria-hidden="true"
                  />
                  Copied!
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Questions
                </>
              )}
            </motion.button>
          </div>
        </div>

        <ul className="mt-4 space-y-2.5">
          {comparison.doctorQuestions.map((question, idx) => (
            <motion.li
              key={idx}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14 + idx * 0.05, duration: 0.22 }}
              className="flex items-start gap-3 rounded-xl border border-[#E3DFD5] bg-white px-4 py-3 text-sm leading-relaxed text-[#102424]"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#133C3E] font-mono text-[11px] font-bold text-white">
                {idx + 1}
              </span>
              <span>{question}</span>
            </motion.li>
          ))}
        </ul>
      </motion.section>

      {/* Medical Disclaimer */}
      <section
        aria-label="Comparison Medical Disclaimer"
        className="rounded-xl border border-[#E8D5B5] bg-[#FDF1DE] p-4 text-xs leading-relaxed text-[#5C3409] sm:text-sm"
      >
        <div className="flex items-start gap-2.5">
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]"
            aria-hidden="true"
          />
          <p>
            <strong className="font-semibold text-[#452404]">
              Medical Disclaimer:
            </strong>{' '}
            Comparing numerical values across different dates does not diagnose
            conditions, evaluate treatment effectiveness, or replace clinical
            review. Lab methodologies and reference ranges can also change over
            time. Always discuss changes with your healthcare provider.
          </p>
        </div>
      </section>
    </div>
  );
}

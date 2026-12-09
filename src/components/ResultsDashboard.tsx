'use client';

import {
  Fragment,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  FileText,
  Globe,
  HeartHandshake,
  Info,
  Languages,
  Loader2,
  MessageSquareHeart,
  Printer,
  Share2,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { InfoTooltip } from '@/components/InfoTooltip';
import { RangeIndicatorBar } from '@/components/RangeIndicatorBar';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { truncateForTts, useReadAloud } from '@/hooks/useReadAloud';
import {
  getLanguageOption,
  type SupportedLanguage,
} from '@/lib/languages';
import type { AnalysisResponse, TestStatus } from '@/types/report';

type PrintMode = 'clinician' | 'caregiver';

const emptySubscribe = () => () => {};

function getFormattedClientDate(): string {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date());
}

interface ResultsDashboardProps {
  results: AnalysisResponse;
  resultsLanguage: SupportedLanguage;
  selectedLanguage: SupportedLanguage;
  isTranslating: boolean;
  onRetranslate: () => void;
  onLanguageChangeAndRetranslate: (language: SupportedLanguage) => void;
  expandedIndices: Set<number>;
  onToggleRow: (index: number) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  audioCacheRef?: RefObject<Map<string, string>>;
}

const STATUS_META: Record<
  TestStatus,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
    rowAccentClass: string;
  }
> = {
  in_range: {
    label: 'In range',
    badgeClass: 'bg-[#E4F6EC] text-[#0F5132]',
    dotClass: 'bg-emerald-600',
    rowAccentClass: '',
  },
  out_of_range: {
    label: 'Outside range',
    badgeClass: 'bg-[#FDF1DE] text-[#854D0E]',
    dotClass: 'bg-amber-600',
    rowAccentClass: 'bg-[#FDF1DE]/25',
  },
  unknown: {
    label: 'Range not supplied',
    badgeClass: 'bg-[#EBF1F6] text-[#475569]',
    dotClass: 'bg-slate-500',
    rowAccentClass: '',
  },
};

const cardRevealVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: index * 0.055,
      duration: 0.22,
      ease: 'easeOut' as const,
    },
  }),
};

export function ResultsDashboard({
  results,
  resultsLanguage,
  selectedLanguage,
  isTranslating,
  onRetranslate,
  onLanguageChangeAndRetranslate,
  expandedIndices,
  onToggleRow,
  onExpandAll,
  onCollapseAll,
  audioCacheRef,
}: ResultsDashboardProps) {
  const [copiedQuestions, setCopiedQuestions] = useState(false);
  const [copiedCaregiver, setCopiedCaregiver] = useState(false);
  const [showCopiedToast, setShowCopiedToast] = useState(false);
  const [printMenuOpen, setPrintMenuOpen] = useState(false);
  const [printMode, setPrintMode] = useState<PrintMode>('clinician');

  const caregiverToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const printMenuRef = useRef<HTMLDivElement>(null);
  const localAudioCacheRef = useRef<Map<string, string>>(new Map());
  const effectiveAudioCacheRef = audioCacheRef ?? localAudioCacheRef;

  const currentResultLangOption = getLanguageOption(resultsLanguage);
  const targetLangOption = getLanguageOption(selectedLanguage);
  const languageMismatch = resultsLanguage !== selectedLanguage;

  const { activeSection, activeStatus, toggle, stop } = useReadAloud(
    results,
    currentResultLangOption.locale,
    resultsLanguage,
    effectiveAudioCacheRef
  );

  const currentDateLabel = useSyncExternalStore(
    emptySubscribe,
    getFormattedClientDate,
    () => ''
  );

  useEffect(() => {
    return () => {
      if (caregiverToastTimerRef.current) {
        clearTimeout(caregiverToastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!printMenuOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        printMenuRef.current &&
        !printMenuRef.current.contains(event.target as Node)
      ) {
        setPrintMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPrintMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [printMenuOpen]);

  const inRangeCount = results.tests.filter(
    (t) => t.status === 'in_range'
  ).length;
  const outOfRangeCount = results.tests.filter(
    (t) => t.status === 'out_of_range'
  ).length;
  const unknownCount = results.tests.filter(
    (t) => t.status === 'unknown'
  ).length;

  const outOfRangeTests = results.tests.filter(
    (t) => t.status === 'out_of_range'
  );
  const otherTests = results.tests.filter((t) => t.status !== 'out_of_range');

  function handleTriggerPrint(mode: PrintMode) {
    stop();
    setPrintMode(mode);
    setPrintMenuOpen(false);
    if (typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.print();
        });
      });
    }
  }

  async function handleCopyQuestions() {
    if (results.doctorQuestions.length === 0) return;
    const formatted = results.doctorQuestions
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

  async function handleCopyForCaregiver() {
    const flaggedBlock =
      outOfRangeTests.length > 0
        ? outOfRangeTests
            .map((test) => {
              const unitText =
                test.unit && test.unit !== 'Not specified'
                  ? ` ${test.unit}`
                  : '';
              return `• ${test.name}: ${test.value}${unitText} (Reference: ${test.referenceRange})`;
            })
            .join('\n')
        : '• No values were flagged as outside range.';

    const questionsBlock =
      results.doctorQuestions.length > 0
        ? results.doctorQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')
        : '• Discuss overall results with the healthcare provider.';

    const message = [
      'Patient Lab Report Summary (MedClear AI)',
      '',
      'Summary:',
      results.overallSummary,
      '',
      'Flagged Out-of-Range Results:',
      flaggedBlock,
      '',
      'Questions for the Doctor:',
      questionsBlock,
      '',
      'Medical Disclaimer: This summary is for educational understanding only. It does not diagnose conditions, prescribe medications, or replace professional medical advice. Always review the full report with a qualified healthcare provider.',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(message);
      setCopiedCaregiver(true);
      setShowCopiedToast(true);
      setTimeout(() => setCopiedCaregiver(false), 2000);
      if (caregiverToastTimerRef.current) {
        clearTimeout(caregiverToastTimerRef.current);
      }
      caregiverToastTimerRef.current = setTimeout(() => {
        setShowCopiedToast(false);
      }, 4000);
    } catch {
      // Clipboard API unavailable in non-secure context; fail silently.
    }
  }

  const questionsSpeechText = truncateForTts(
    results.doctorQuestions.map((q, idx) => `${idx + 1}. ${q}`).join(' ')
  );

  const flaggedFindingsText =
    outOfRangeTests.length > 0
      ? `Key flagged findings: ${outOfRangeTests
          .map((t) => {
            const unitText =
              t.unit && t.unit !== 'Not specified' ? ` ${t.unit}` : '';
            return `${t.name} ${t.value}${unitText}`;
          })
          .join(', ')}.`
      : '';

  const summarySpeechText = truncateForTts(
    [
      results.overallSummary,
      flaggedFindingsText,
      results.doctorQuestions.length > 0
        ? `Questions for your doctor: ${results.doctorQuestions
            .map((q, idx) => `${idx + 1}. ${q}`)
            .join(' ')}`
        : '',
    ]
      .filter(Boolean)
      .join(' ')
  );

  return (
    <div aria-live="polite">
      {/* Interactive Screen View */}
      <div className="no-print space-y-6">
        {/* Top Action Bar with Neural Read Aloud, Copy for Caregiver, and Print Dropdown */}
        <motion.div
          custom={0}
          initial="hidden"
          animate="visible"
          variants={cardRevealVariants}
          className="flex flex-col gap-3 rounded-2xl border border-[#E3DFD5] bg-[#FAF9F6] px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-6"
        >
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#5A6C6C]">
              Results Summary
            </p>
            <h2 className="mt-0.5 font-serif text-2xl font-normal tracking-tight text-[#102424]">
              Your Explained Lab Report
            </h2>
            <p className="text-xs text-[#4E6161] sm:text-sm">
              Listen aloud, copy a caregiver note, or print a clinician or
              family handout.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ReadAloudButton
              status={activeSection === 'summary' ? activeStatus : 'idle'}
              onClick={() => toggle('summary', summarySpeechText)}
            />

            {/* Toolbar Report Language Pill Dropdown */}
            <div className="print:hidden inline-flex items-center gap-1.5 rounded-full border border-[#E3DFD5] bg-white px-3 py-1.5 text-xs font-semibold text-[#102424] shadow-2xs transition-colors duration-120 hover:border-[#133C3E]/40">
              {isTranslating ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-[#133C3E]"
                  aria-hidden="true"
                />
              ) : (
                <Globe
                  className="h-3.5 w-3.5 text-[#133C3E]"
                  aria-hidden="true"
                />
              )}
              <label
                htmlFor="results-toolbar-language"
                className="text-[#4E6161]"
              >
                Report Language:
              </label>
              <select
                id="results-toolbar-language"
                value={selectedLanguage}
                disabled={isTranslating}
                onChange={(e) => {
                  const nextLang = e.target.value as SupportedLanguage;
                  stop();
                  onLanguageChangeAndRetranslate(nextLang);
                }}
                className="cursor-pointer bg-transparent pr-1 font-semibold text-[#102424] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
                <option value="bn">বাংলা</option>
              </select>
            </div>

            <motion.button
              type="button"
              onClick={handleCopyForCaregiver}
              whileHover={{ y: -0.5 }}
              whileTap={{ y: 1 }}
              transition={{ duration: 0.12 }}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#133C3E] ${
                copiedCaregiver
                  ? 'border-[#133C3E]/30 bg-[#E6F2F1] text-[#133C3E]'
                  : 'border-[#E3DFD5] bg-white text-[#102424] hover:bg-[#F4F2EC]'
              }`}
            >
              {copiedCaregiver ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#133C3E]" aria-hidden="true" />
                  Copied!
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 text-[#133C3E]" aria-hidden="true" />
                  Copy for Caregiver
                </>
              )}
            </motion.button>

            {/* Print / Export Dropdown */}
            <div ref={printMenuRef} className="relative">
              <motion.button
                type="button"
                aria-haspopup="menu"
                aria-expanded={printMenuOpen}
                onClick={() => setPrintMenuOpen((prev) => !prev)}
                whileHover={{ y: -0.5 }}
                whileTap={{ y: 1 }}
                transition={{ duration: 0.12 }}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#E3DFD5] bg-white px-3.5 py-2 text-xs font-semibold text-[#102424] shadow-2xs transition-colors duration-120 hover:bg-[#F4F2EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#133C3E]"
              >
                <Printer className="h-3.5 w-3.5 text-[#133C3E]" aria-hidden="true" />
                <span>Print / Export Summary</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#5A6C6C] transition-transform duration-150 ${
                    printMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </motion.button>

              <AnimatePresence>
                {printMenuOpen && (
                  <motion.div
                    role="menu"
                    aria-label="Print handout format"
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 z-50 mt-2 w-72 origin-top-right rounded-2xl border border-[#E3DFD5] bg-white p-1.5 shadow-xl"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleTriggerPrint('clinician')}
                      className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-120 hover:bg-[#F4F2EC]"
                    >
                      <FileText
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#133C3E]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#102424]">
                          Print Clinician Handout
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-[#5A6C6C]">
                          Compact results table, range bars, and doctor
                          questions with checkboxes.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleTriggerPrint('caregiver')}
                      className="mt-0.5 flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-120 hover:bg-[#F4F2EC]"
                    >
                      <HeartHandshake
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#133C3E]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#102424]">
                          Print Caregiver Sheet
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-[#5A6C6C]">
                          Warm 1-page family guide with summary, flagged tests,
                          and key reminders.
                        </p>
                      </div>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>

        {/* Re-translate Banner when selected language differs from displayed results */}
        <AnimatePresence>
          {languageMismatch && (
            <motion.div
              role="region"
              aria-label="Language change notice"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-3 rounded-2xl border border-[#C6D8CE] bg-[#D8E6E0] px-4 py-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5 text-sm text-[#102424]">
                <Languages
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#133C3E]"
                  aria-hidden="true"
                />
                <p>
                  These results are currently displayed in{' '}
                  <strong className="font-semibold">
                    {currentResultLangOption.nativeLabel}
                  </strong>
                  . Translate the explanations, key points, and doctor questions
                  into{' '}
                  <strong className="font-semibold">
                    {targetLangOption.nativeLabel}
                  </strong>
                  ?
                </p>
              </div>

              <motion.button
                type="button"
                onClick={onRetranslate}
                disabled={isTranslating}
                aria-busy={isTranslating}
                whileTap={!isTranslating ? { y: 1 } : undefined}
                transition={{ duration: 0.12 }}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#133C3E] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition-colors duration-120 hover:bg-[#1B4D50] active:bg-[#0B2B2C] disabled:cursor-not-allowed disabled:bg-[#E3DFD5] disabled:text-[#8E9A97]"
              >
                {isTranslating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Translating...
                  </>
                ) : (
                  <>
                    <Languages className="h-4 w-4" aria-hidden="true" />
                    Translate to {targetLangOption.label}
                  </>
                )}
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Concise Summary Card */}
        <motion.section
          custom={1}
          initial="hidden"
          animate="visible"
          variants={cardRevealVariants}
          aria-label="Overall Summary"
          className="rounded-2xl border border-[#E3DFD5] bg-[#FAF9F6] p-6 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-[#D8E6E0] p-2.5 text-[#133C3E]">
              <MessageSquareHeart className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-xl font-normal tracking-tight text-[#102424]">
                  Plain-Language Summary
                </h2>
                <span className="rounded-full border border-[#E3DFD5] bg-white px-2.5 py-0.5 text-xs font-medium text-[#4E6161]">
                  {currentResultLangOption.nativeLabel}
                </span>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#2C3B39] sm:text-base">
                {results.overallSummary}
              </p>

              {results.tests.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E4F6EC] px-3 py-1 text-xs font-semibold text-[#0F5132]">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full bg-emerald-600"
                    />
                    {inRangeCount} In range
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF1DE] px-3 py-1 text-xs font-semibold text-[#854D0E]">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full bg-amber-600"
                    />
                    {outOfRangeCount} Outside range
                  </span>
                  {unknownCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF1F6] px-3 py-1 text-xs font-semibold text-[#475569]">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-slate-500"
                      />
                      {unknownCount} Range not supplied
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </motion.section>

        {/* Results Table with Expandable Explanations */}
        <motion.section
          custom={2}
          initial="hidden"
          animate="visible"
          variants={cardRevealVariants}
          aria-label="Lab Test Results Breakdown"
          className="overflow-hidden rounded-2xl border border-[#E3DFD5] bg-[#FAF9F6] shadow-xs"
        >
          <div className="flex flex-col gap-3 border-b border-[#E3DFD5] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="font-serif text-xl font-normal tracking-tight text-[#102424]">
                Your Lab Results
              </h2>
              <p className="text-sm text-[#4E6161]">
                Select any test row to view its plain-language explanation.
              </p>
            </div>

            {results.tests.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onExpandAll}
                  className="rounded-full border border-[#E3DFD5] bg-white px-3 py-1.5 text-xs font-semibold text-[#102424] transition-colors duration-120 hover:bg-[#F4F2EC]"
                >
                  Expand All
                </button>
                <button
                  type="button"
                  onClick={onCollapseAll}
                  className="rounded-full border border-[#E3DFD5] bg-white px-3 py-1.5 text-xs font-semibold text-[#102424] transition-colors duration-120 hover:bg-[#F4F2EC]"
                >
                  Collapse All
                </button>
              </div>
            )}
          </div>

          {results.tests.length === 0 ? (
            <div className="p-6 text-center text-sm text-[#4E6161]">
              No individual lab test rows were extracted from this input. Please
              verify the document is clear or enter values manually.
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
                      Result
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
                    <th scope="col" className="px-4 py-3.5">
                      <span className="inline-flex items-center">
                        Status
                        <InfoTooltip
                          title="Range status"
                          body="Indicates whether the value falls inside the lab's printed interval. Omitted ranges are never guessed."
                        />
                      </span>
                    </th>
                    <th scope="col" className="px-5 py-3.5 text-right sm:px-6">
                      Explanation
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3DFD5] bg-white text-sm">
                  {results.tests.map((test, index) => {
                    const meta = STATUS_META[test.status];
                    const isExpanded = expandedIndices.has(index);
                    const detailId = `test-explanation-${index}`;

                    return (
                      <Fragment key={`${test.name}-${index}`}>
                        <motion.tr
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            delay: Math.min(index * 0.045, 0.3),
                            duration: 0.22,
                            ease: 'easeOut',
                          }}
                          className={`transition-colors hover:bg-[#FAF9F6] ${meta.rowAccentClass}`}
                        >
                          <td className="px-5 py-4 font-semibold text-[#102424] sm:px-6">
                            {test.name}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 font-mono tabular-nums text-[#102424]">
                            {test.value}{' '}
                            {test.unit && test.unit !== 'Not specified' && (
                              <span className="font-sans text-xs text-[#5A6C6C]">
                                {test.unit}
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-[#4E6161]">
                            <div
                              className={
                                test.referenceRange ===
                                'Range not supplied by report'
                                  ? 'italic text-[#64748B]'
                                  : 'font-mono text-xs tabular-nums sm:text-sm'
                              }
                            >
                              {test.referenceRange}
                            </div>
                            <RangeIndicatorBar
                              referenceRange={test.referenceRange}
                              status={test.status}
                              value={test.value}
                            />
                          </td>
                          <td className="whitespace-nowrap px-4 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${meta.badgeClass}`}
                            >
                              <span
                                aria-hidden="true"
                                className={`h-2 w-2 rounded-full ${meta.dotClass}`}
                              />
                              {meta.label}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-right sm:px-6">
                            <motion.button
                              type="button"
                              aria-expanded={isExpanded}
                              aria-controls={detailId}
                              onClick={() => onToggleRow(index)}
                              whileTap={{ y: 1 }}
                              transition={{ duration: 0.12 }}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E3DFD5] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#102424] transition-colors duration-120 hover:bg-[#D8E6E0]/50"
                            >
                              {isExpanded ? (
                                <>
                                  Hide
                                  <ChevronUp
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </>
                              ) : (
                                <>
                                  Explain
                                  <ChevronDown
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </>
                              )}
                            </motion.button>
                          </td>
                        </motion.tr>

                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <tr id={detailId} className="bg-[#F4F2EC]/65">
                              <td colSpan={5} className="p-0">
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.18, ease: 'easeOut' }}
                                  className="overflow-hidden px-5 py-4 sm:px-6"
                                >
                                  <div className="rounded-xl border border-[#E3DFD5] bg-[#FAF9F6] p-4">
                                    <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#133C3E]">
                                      What This Means &bull; {test.name}
                                    </p>
                                    <p className="mt-1.5 text-sm leading-relaxed text-[#2C3B39]">
                                      {test.plainLanguageExplanation}
                                    </p>
                                  </div>
                                </motion.div>
                              </td>
                            </tr>
                          )}
                        </AnimatePresence>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </motion.section>

        {/* Side-by-side Important Points + Questions for Your Doctor */}
        <motion.div
          custom={3}
          initial="hidden"
          animate="visible"
          variants={cardRevealVariants}
          className="grid grid-cols-1 gap-6 lg:grid-cols-2"
        >
          {/* Important Points to Keep in Mind Card */}
          <section
            aria-label="Important Points to Keep in Mind"
            className="flex flex-col rounded-2xl border border-[#E3DFD5] bg-[#FAF9F6] p-6 shadow-xs"
          >
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-[#E8EEF5] p-2.5 text-[#133C3E]">
                <Info className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-serif text-xl font-normal tracking-tight text-[#102424]">
                  Important Points to Keep in Mind
                </h2>
                <p className="text-xs text-[#4E6161] sm:text-sm">
                  Neutral context to help you understand your readings.
                </p>
              </div>
            </div>

            <ul className="mt-4 space-y-2.5">
              {results.importantPoints.map((point, idx) => (
                <motion.li
                  key={idx}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 + idx * 0.05, duration: 0.22 }}
                  className="flex items-start gap-2.5 rounded-xl border border-[#E3DFD5] bg-white px-4 py-3 text-sm leading-relaxed text-[#102424]"
                >
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#133C3E]"
                  />
                  <span>{point}</span>
                </motion.li>
              ))}
            </ul>
          </section>

          {/* Questions for Your Doctor Card */}
          <section
            aria-label="Questions for Your Doctor"
            className="flex flex-col rounded-2xl border border-[#E3DFD5] bg-[#FAF9F6] p-6 shadow-xs"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-[#D8E6E0] p-2.5 text-[#133C3E]">
                  <Stethoscope className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-serif text-xl font-normal tracking-tight text-[#102424]">
                    Questions for Your Doctor
                  </h2>
                  <p className="text-xs text-[#4E6161] sm:text-sm">
                    Bring these questions to your next visit.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {results.doctorQuestions.length > 0 && (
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
                      Copy
                    </>
                  )}
                </motion.button>
              </div>
            </div>

            <ul className="mt-4 space-y-2.5">
              {results.doctorQuestions.map((question, idx) => (
                <motion.li
                  key={idx}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 + idx * 0.05, duration: 0.22 }}
                  className="flex items-start gap-3 rounded-xl border border-[#E3DFD5] bg-white px-4 py-3 text-sm leading-relaxed text-[#102424]"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#133C3E] font-mono text-[11px] font-bold text-white">
                    {idx + 1}
                  </span>
                  <span>{question}</span>
                </motion.li>
              ))}
            </ul>
          </section>
        </motion.div>
      </div>

      {/* Caregiver Copied Toast */}
      <AnimatePresence>
        {showCopiedToast && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="no-print fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-[#102424] px-5 py-3 text-sm font-medium text-white shadow-xl"
          >
            <Check className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
            <span>Summary copied for your caregiver.</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Print-Only View: Switches cleanly between Clinician Handout and Caregiver Sheet */}
      {printMode === 'clinician' ? (
        <article
          aria-label="Printable Clinician Handout"
          className="print-only space-y-5 text-slate-900"
        >
          <header className="border-b-2 border-slate-800 pb-3">
            <div className="flex items-baseline justify-between gap-4">
              <h1 className="font-serif text-2xl font-bold tracking-tight text-slate-950">
                Patient Lab Report Summary
              </h1>
              {currentDateLabel && (
                <p className="font-mono text-sm font-medium text-slate-700">
                  Date: {currentDateLabel}
                </p>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-600">
              MedClear AI &middot; Clinician Handout (
              {currentResultLangOption.nativeLabel})
            </p>
          </header>

          <section className="print-avoid-break">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
              Summary
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-800">
              {results.overallSummary}
            </p>
          </section>

          {results.tests.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-800">
                Lab Results Overview
              </h2>
              <table className="w-full border-collapse border border-slate-300 text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                      Test Name
                    </th>
                    <th className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                      Result
                    </th>
                    <th className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                      Reference Range
                    </th>
                    <th className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {results.tests.map((test, index) => {
                    const isOutOfRange = test.status === 'out_of_range';
                    const statusLabel = STATUS_META[test.status].label;

                    return (
                      <tr
                        key={`print-${test.name}-${index}`}
                        className={
                          isOutOfRange
                            ? 'bg-amber-100/80 font-semibold text-slate-950'
                            : 'bg-white text-slate-800'
                        }
                      >
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {test.name}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono">
                          {test.value}
                          {test.unit && test.unit !== 'Not specified'
                            ? ` ${test.unit}`
                            : ''}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          <div
                            className={
                              test.referenceRange ===
                              'Range not supplied by report'
                                ? 'italic text-slate-500'
                                : undefined
                            }
                          >
                            {test.referenceRange}
                          </div>
                          <RangeIndicatorBar
                            referenceRange={test.referenceRange}
                            status={test.status}
                            value={test.value}
                          />
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          <span
                            className={
                              isOutOfRange
                                ? 'inline-block rounded border border-amber-700 bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-950'
                                : 'text-xs'
                            }
                          >
                            {statusLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          )}

          {results.importantPoints.length > 0 && (
            <section className="print-avoid-break rounded-lg border border-slate-300 p-3.5">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                Important Points to Keep in Mind
              </h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-800">
                {results.importantPoints.map((point, idx) => (
                  <li key={`print-point-${idx}`}>{point}</li>
                ))}
              </ul>
            </section>
          )}

          {results.doctorQuestions.length > 0 && (
            <section className="print-avoid-break rounded-lg border border-slate-300 p-3.5">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                Questions for the Doctor
              </h2>
              <ul className="mt-2.5 space-y-3 text-xs text-slate-900">
                {results.doctorQuestions.map((question, idx) => (
                  <li key={`print-q-${idx}`} className="space-y-1.5">
                    <div className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 inline-block h-3.5 w-3.5 shrink-0 rounded-xs border border-slate-700"
                      />
                      <span className="font-medium leading-snug">
                        {idx + 1}. {question}
                      </span>
                    </div>
                    <div className="ml-5 border-b border-dashed border-slate-400 pt-3 text-[10px] text-slate-500">
                      Notes:
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <footer className="print-avoid-break border-t-2 border-slate-300 pt-3">
            <div className="flex items-start gap-2 rounded-lg border border-slate-400 bg-slate-50 p-3 text-[11px] leading-snug text-slate-800">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-slate-700"
                aria-hidden="true"
              />
              <p>
                <strong>Medical Disclaimer:</strong> This summary provides
                plain-language educational explanations of lab terminology and
                reference ranges only. It does not diagnose diseases, prescribe
                medications, recommend treatments, or replace professional
                medical advice. Always review your full lab report with a
                qualified healthcare provider and do not ignore any result based
                on this summary.
              </p>
            </div>
          </footer>
        </article>
      ) : (
        <article
          aria-label="Printable Caregiver Sheet"
          className="print-only space-y-5 text-slate-900"
        >
          <header className="border-b-2 border-[#133C3E] pb-3">
            <div className="flex items-baseline justify-between gap-4">
              <h1 className="font-serif text-2xl font-bold tracking-tight text-slate-950">
                Family &amp; Caregiver Lab Guide
              </h1>
              {currentDateLabel && (
                <p className="font-mono text-sm font-medium text-slate-700">
                  Date: {currentDateLabel}
                </p>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-600">
              MedClear AI &middot; Plain-Language Caregiver Summary (
              {currentResultLangOption.nativeLabel})
            </p>
          </header>

          {/* Warm Overall Summary */}
          <section className="print-avoid-break rounded-lg border border-slate-300 bg-[#F4F2EC] p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#133C3E]">
              At-a-Glance Summary
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-900">
              {results.overallSummary}
            </p>
          </section>

          {/* Highlighted Out-of-Range Tests with Plain-Language Explanations */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Values Highlighted Outside Lab Range
            </h2>
            {outOfRangeTests.length === 0 ? (
              <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950">
                None of the listed tests fell outside the laboratory&apos;s
                printed reference range.
              </p>
            ) : (
              <div className="space-y-2.5">
                {outOfRangeTests.map((test, idx) => (
                  <div
                    key={`caregiver-oor-${test.name}-${idx}`}
                    className="print-avoid-break rounded-lg border border-amber-300 bg-[#FDF1DE]/60 p-3"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-bold text-slate-950">
                        {test.name}
                      </span>
                      <span className="font-mono text-xs font-semibold text-amber-950">
                        {test.value}
                        {test.unit && test.unit !== 'Not specified'
                          ? ` ${test.unit}`
                          : ''}{' '}
                        (Lab range: {test.referenceRange})
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-800">
                      {test.plainLanguageExplanation}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {otherTests.length > 0 && (
              <p className="text-[11px] leading-relaxed text-slate-600">
                <strong>Other tests reviewed:</strong>{' '}
                {otherTests
                  .map((t) => {
                    const unit =
                      t.unit && t.unit !== 'Not specified' ? ` ${t.unit}` : '';
                    return `${t.name} (${t.value}${unit})`;
                  })
                  .join(', ')}
                .
              </p>
            )}
          </section>

          {/* Key Things to Keep in Mind */}
          {results.importantPoints.length > 0 && (
            <section className="print-avoid-break rounded-lg border border-slate-300 p-3.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Key Things to Keep in Mind
              </h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-800">
                {results.importantPoints.map((point, idx) => (
                  <li key={`cg-point-${idx}`}>{point}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Questions to Ask at the Appointment */}
          {results.doctorQuestions.length > 0 && (
            <section className="print-avoid-break rounded-lg border border-slate-300 p-3.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Questions to Ask at the Appointment
              </h2>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-900">
                {results.doctorQuestions.map((question, idx) => (
                  <li key={`cg-q-${idx}`}>{question}</li>
                ))}
              </ol>
            </section>
          )}

          {/* Medical Disclaimer at the bottom */}
          <footer className="print-avoid-break border-t-2 border-slate-300 pt-3">
            <div className="flex items-start gap-2 rounded-lg border border-slate-400 bg-slate-50 p-3 text-[11px] leading-snug text-slate-800">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-slate-700"
                aria-hidden="true"
              />
              <p>
                <strong>Medical Disclaimer:</strong> This caregiver guide
                provides plain-language educational explanations of lab
                terminology and reference ranges only. It does not diagnose
                diseases, prescribe medications, recommend treatments, or
                replace professional medical advice. Always review the full
                report with a qualified healthcare provider.
              </p>
            </div>
          </footer>
        </article>
      )}
    </div>
  );
}

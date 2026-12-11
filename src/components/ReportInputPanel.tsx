'use client';

import { useEffect, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  Download,
  FileText,
  FlaskConical,
  GitCompareArrows,
  Loader2,
  PencilLine,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CompareReportSlot,
  type CompareReportInputState,
  type ReportSlotMode,
} from '@/components/CompareReportSlot';
import { compressImageForUpload } from '@/lib/imageCompression';
import type { SupportedLanguage } from '@/lib/languages';
import type { ManualTestEntry } from '@/types/report';

export type InputTab = 'upload' | 'manual' | 'compare';

const ENTRY_LANGUAGE_OPTIONS: {
  code: SupportedLanguage;
  shortLabel: string;
  ariaLabel: string;
}[] = [
  { code: 'en', shortLabel: 'English', ariaLabel: 'English' },
  { code: 'hi', shortLabel: 'हिन्दी', ariaLabel: 'Hindi' },
  { code: 'bn', shortLabel: 'বাংলা', ariaLabel: 'Bengali' },
];

interface ReportInputPanelProps {
  activeTab: InputTab;
  onTabChange: (tab: InputTab) => void;
  selectedLanguage: SupportedLanguage;
  onLanguageChange: (language: SupportedLanguage) => void;
  selectedFile: File | null;
  onFileChange: (file: File | null) => void;
  fileInputKey: number;
  manualTests: ManualTestEntry[];
  onUpdateManualTest: (
    id: string,
    field: keyof Omit<ManualTestEntry, 'id'>,
    value: string
  ) => void;
  onAddManualRow: () => void;
  onRemoveManualRow: (id: string) => void;
  onLoadSampleCbc: () => void;
  onAnalyze: () => void;
  isAnalyzing: boolean;
  compareEarlier: CompareReportInputState;
  compareNewer: CompareReportInputState;
  onCompareDateChange: (slot: 'earlier' | 'newer', date: string) => void;
  onCompareModeChange: (slot: 'earlier' | 'newer', mode: ReportSlotMode) => void;
  onCompareFileChange: (slot: 'earlier' | 'newer', file: File | null) => void;
  onCompareUpdateTest: (
    slot: 'earlier' | 'newer',
    id: string,
    field: keyof Omit<ManualTestEntry, 'id'>,
    value: string
  ) => void;
  onCompareAddRow: (slot: 'earlier' | 'newer') => void;
  onCompareRemoveRow: (slot: 'earlier' | 'newer', id: string) => void;
  onLoadSampleComparison: () => void;
  onCompareSubmit: () => void;
  isComparing: boolean;
}

const ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function isSupportedReportFile(file: File): boolean {
  const mime = file.type.toLowerCase().trim();
  if (ACCEPTED_MIME_TYPES.has(mime)) return true;
  const lower = file.name.toLowerCase();
  return (
    lower.endsWith('.pdf') ||
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp')
  );
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isSlotReady(slot: CompareReportInputState): boolean {
  if (!slot.date.trim()) return false;
  if (slot.mode === 'upload') return slot.file !== null;
  return slot.tests.some(
    (row) => row.name.trim().length > 0 && row.value.trim().length > 0
  );
}

const PROGRESS_STAGES = [
  'Reading your report...',
  'Checking reference ranges...',
  'Preparing plain-language notes...',
] as const;

export function ReportInputPanel({
  activeTab,
  onTabChange,
  selectedLanguage,
  onLanguageChange,
  selectedFile,
  onFileChange,
  fileInputKey,
  manualTests,
  onUpdateManualTest,
  onAddManualRow,
  onRemoveManualRow,
  onLoadSampleCbc,
  onAnalyze,
  isAnalyzing,
  compareEarlier,
  compareNewer,
  onCompareDateChange,
  onCompareModeChange,
  onCompareFileChange,
  onCompareUpdateTest,
  onCompareAddRow,
  onCompareRemoveRow,
  onLoadSampleComparison,
  onCompareSubmit,
  isComparing,
}: ReportInputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectionSeqRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [unsupportedFileError, setUnsupportedFileError] = useState(false);
  const [isAutoLoadingSample, setIsAutoLoadingSample] = useState(false);
  const [isCompressingFile, setIsCompressingFile] = useState(false);
  const [progressStageIdx, setProgressStageIdx] = useState(0);

  const isBusy = isAnalyzing || isComparing || isCompressingFile;

  // Timed progressive analyzing feedback (0-1.5s, 1.5-4s, 4s+)
  useEffect(() => {
    if (!isBusy) return;

    const t0 = setTimeout(() => setProgressStageIdx(0), 0);
    const t1 = setTimeout(() => setProgressStageIdx(1), 1500);
    const t2 = setTimeout(() => setProgressStageIdx(2), 4000);

    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isBusy]);

  async function handleAutoLoadSampleImage() {
    setIsAutoLoadingSample(true);
    setUnsupportedFileError(false);
    try {
      const response = await fetch('/sample-lab-report.png');
      if (!response.ok) return;
      const blob = await response.blob();
      const sampleFile = new File([blob], 'sample-lab-report.png', {
        type: 'image/png',
      });
      onFileChange(sampleFile);
    } finally {
      setIsAutoLoadingSample(false);
    }
  }

  async function processSelectedFile(file: File | null) {
    const seq = ++selectionSeqRef.current;

    if (!file) {
      setUnsupportedFileError(false);
      setIsCompressingFile(false);
      onFileChange(null);
      return;
    }

    if (!isSupportedReportFile(file)) {
      setUnsupportedFileError(true);
      setIsCompressingFile(false);
      onFileChange(null);
      return;
    }

    setUnsupportedFileError(false);

    if (file.type.toLowerCase().startsWith('image/')) {
      setIsCompressingFile(true);
      try {
        const prepared = await compressImageForUpload(file);
        if (seq !== selectionSeqRef.current) return;
        onFileChange(prepared);
      } finally {
        if (seq === selectionSeqRef.current) {
          setIsCompressingFile(false);
        }
      }
      return;
    }

    onFileChange(file);
  }

  const hasValidManualTest = manualTests.some(
    (row) => row.name.trim().length > 0 && row.value.trim().length > 0
  );
  const canSubmit =
    !isBusy &&
    (activeTab === 'upload'
      ? selectedFile !== null
      : activeTab === 'manual'
        ? hasValidManualTest
        : isSlotReady(compareEarlier) && isSlotReady(compareNewer));

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const dropped = event.dataTransfer.files?.[0] ?? null;
    processSelectedFile(dropped);
  }

  const activeProgressText = isBusy
    ? PROGRESS_STAGES[progressStageIdx]
    : activeTab === 'compare'
      ? 'Compare Reports'
      : 'Analyze Report';

  return (
    <section
      aria-label="Lab Report Input"
      className="no-print rounded-2xl border border-[#E3DFD5] bg-[#FAF9F6] p-6 shadow-xs"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#5A6C6C]">
            {activeTab === 'compare' ? 'Report Comparison' : 'Report Entry'}
          </p>
          <h2 className="mt-1 font-serif text-2xl font-normal tracking-tight text-[#102424] sm:text-[28px]">
            {activeTab === 'compare'
              ? 'Compare two dated lab reports'
              : 'Add your lab report'}
          </h2>
          <p className="mt-0.5 text-sm text-[#4E6161]">
            {activeTab === 'compare'
              ? 'Only tests with matching names (case-insensitive) and measurement units are compared.'
              : 'Upload a file or enter results yourself.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
          {/* Segmented Explanation Language Pill */}
          <div className="print:hidden flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#5A6C6C]">
              Explanation language:
            </span>
            <div
              role="radiogroup"
              aria-label="Explanation language"
              className="inline-flex rounded-full border border-[#E3DFD5] bg-[#F4F2EC] p-0.5"
            >
              {ENTRY_LANGUAGE_OPTIONS.map((option) => {
                const isSelected = selectedLanguage === option.code;
                return (
                  <button
                    key={option.code}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={option.ariaLabel}
                    disabled={isBusy}
                    onClick={() => onLanguageChange(option.code)}
                    className={`relative rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 ${
                      isSelected
                        ? 'text-white'
                        : 'text-[#5A6C6C] hover:text-[#102424]'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="entry-language-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 440,
                          damping: 34,
                        }}
                        className="absolute inset-0 rounded-full bg-[#133C3E] shadow-2xs"
                      />
                    )}
                    <span className="relative z-10">{option.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeTab === 'compare' && (
            <motion.button
              type="button"
              onClick={onLoadSampleComparison}
              disabled={isBusy}
              whileHover={!isBusy ? { y: -0.5 } : undefined}
              whileTap={!isBusy ? { y: 1 } : undefined}
              transition={{ duration: 0.12 }}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-[#E3DFD5] bg-white px-4 py-2 text-xs font-semibold text-[#102424] shadow-2xs transition-colors duration-120 hover:bg-[#D8E6E0]/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E] focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <FlaskConical
                className="h-3.5 w-3.5 text-[#133C3E]"
                aria-hidden="true"
              />
              Load Sample Comparison
            </motion.button>
          )}
        </div>
      </div>

      {/* Underline Sub-Tabs for Single Report Mode */}
      {activeTab !== 'compare' && (
        <div
          role="tablist"
          aria-label="Single report input method"
          className="mt-5 flex items-center gap-6 border-b border-[#E3DFD5]"
        >
          {[
            {
              id: 'upload' as const,
              label: 'Upload PDF / Image',
              Icon: FileText,
            },
            {
              id: 'manual' as const,
              label: 'Manual Entry',
              Icon: PencilLine,
            },
          ].map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                id={`tab-${id}`}
                role="tab"
                type="button"
                aria-selected={isActive}
                aria-controls={`panel-${id}`}
                onClick={() => onTabChange(id)}
                className={`relative flex items-center gap-2 pb-3 text-sm font-semibold transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E] focus-visible:ring-offset-4 ${
                  isActive
                    ? 'text-[#102424]'
                    : 'text-[#5A6C6C] hover:text-[#102424]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
                {isActive && (
                  <motion.span
                    layoutId="single-entry-tab-underline"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute right-0 -bottom-px left-0 h-0.5 bg-[#133C3E]"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-5">
        <AnimatePresence mode="wait" initial={false}>
          {activeTab === 'upload' ? (
            <motion.div
              key="panel-upload"
              id="panel-upload"
              role="tabpanel"
              aria-labelledby="tab-upload"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="space-y-4"
            >
              <input
                key={fileInputKey}
                ref={fileInputRef}
                id="lab-report-file"
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp"
                aria-label="Upload lab report PDF or image file"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  processSelectedFile(file);
                }}
                className="sr-only"
              />

              <motion.div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                animate={{ scale: isDragging ? 1.005 : 1 }}
                transition={{ duration: 0.12 }}
                className={`cursor-pointer rounded-2xl border-2 px-5 py-8 text-center transition-colors duration-120 ${
                  isDragging
                    ? 'border-solid border-[#133C3E] bg-[#DCEAE4]'
                    : unsupportedFileError
                      ? 'border-dashed border-[#E5A5A5] bg-[#FDECEC]'
                      : 'border-dashed border-[#D6D3C9] bg-[#EFF4F2]/75 hover:border-[#133C3E]/60 hover:bg-[#E7F0EC]'
                }`}
              >
                <div
                  className={`mx-auto flex h-11 w-11 items-center justify-center rounded-xl border shadow-2xs ${
                    unsupportedFileError
                      ? 'border-[#E5A5A5] bg-white text-rose-600'
                      : 'border-[#E3DFD5] bg-white text-[#133C3E]'
                  }`}
                >
                  {unsupportedFileError ? (
                    <AlertCircle className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>

                <p
                  className={`mt-3 text-sm font-semibold ${
                    unsupportedFileError ? 'text-rose-700' : 'text-[#102424]'
                  }`}
                >
                  {isDragging
                    ? 'Drop your lab report here'
                    : unsupportedFileError
                      ? 'Unsupported file type'
                      : 'Drag and drop your lab report here, or browse'}
                </p>

                <p
                  className={`mt-1 text-xs ${
                    unsupportedFileError ? 'text-rose-600' : 'text-[#5A6C6C]'
                  }`}
                >
                  {unsupportedFileError
                    ? 'Please upload a PDF, PNG or JPG'
                    : 'PDF, PNG or JPG'}
                </p>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-4 flex flex-wrap items-center justify-center gap-2.5"
                >
                  <motion.a
                    href="/sample-lab-report.png"
                    download="sample-lab-report.png"
                    whileHover={{ y: -0.5 }}
                    whileTap={{ y: 1 }}
                    transition={{ duration: 0.12 }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E3DFD5] bg-white px-3.5 py-1.5 text-xs font-medium text-[#102424] shadow-2xs transition-colors duration-120 hover:bg-[#FAF9F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#133C3E]" aria-hidden="true" />
                    Download Sample Lab Report
                  </motion.a>

                  <motion.button
                    type="button"
                    onClick={handleAutoLoadSampleImage}
                    disabled={isBusy || isAutoLoadingSample}
                    whileHover={!isBusy ? { y: -0.5 } : undefined}
                    whileTap={!isBusy ? { y: 1 } : undefined}
                    transition={{ duration: 0.12 }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E3DFD5] bg-white px-3.5 py-1.5 text-xs font-medium text-[#102424] shadow-2xs transition-colors duration-120 hover:bg-[#FAF9F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#133C3E]" aria-hidden="true" />
                    {isAutoLoadingSample
                      ? 'Loading Sample...'
                      : 'Auto-Load Sample Image'}
                  </motion.button>
                </div>

                <p
                  onClick={(e) => e.stopPropagation()}
                  className="mt-2.5 inline-flex items-center rounded-full border border-[#E3DFD5] bg-white/80 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#5A6C6C]"
                >
                  Sample CBC Report (Synthetic Demo Data)
                </p>
              </motion.div>

              <p className="text-xs text-[#5A6C6C]">
                Upload any real or custom lab report (PNG, JPG, PDF) for live AI
                extraction &mdash; no pre-canned responses.
              </p>

              {/* File Selected Bar */}
              <AnimatePresence>
                {selectedFile && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                    className="flex flex-col gap-3 rounded-2xl border border-[#E3DFD5] bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF3F1] text-[#133C3E]">
                        <FileText className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-mono text-sm font-semibold text-[#102424]">
                          {selectedFile.name}
                        </p>
                        <p className="font-mono text-xs text-[#5A6C6C]">
                          {formatFileSize(selectedFile.size)} &bull; Ready to
                          analyze
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={() => processSelectedFile(null)}
                        aria-label={`Remove selected file ${selectedFile.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E3DFD5] bg-[#FAF9F6] text-[#5A6C6C] transition-colors duration-120 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E] focus-visible:ring-offset-1"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <motion.button
                        type="button"
                        onClick={onAnalyze}
                        disabled={!canSubmit}
                        aria-busy={isBusy}
                        whileHover={canSubmit ? { y: -0.5 } : undefined}
                        whileTap={canSubmit ? { y: 1 } : undefined}
                        transition={{ duration: 0.12 }}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#133C3E] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition-colors duration-120 hover:bg-[#1B4D50] active:bg-[#0B2B2C] disabled:cursor-not-allowed disabled:bg-[#E3DFD5] disabled:text-[#8E9A97]"
                      >
                        {isBusy ? (
                          <>
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                            {activeProgressText}
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-4 w-4" aria-hidden="true" />
                            Analyze Report
                          </>
                        )}
                      </motion.button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ) : activeTab === 'manual' ? (
            <motion.div
              key="panel-manual"
              id="panel-manual"
              role="tabpanel"
              aria-labelledby="tab-manual"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="space-y-4"
            >
              <div className="hidden grid-cols-12 gap-3 px-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#5A6C6C] sm:grid">
                <div className="col-span-4">Test Name</div>
                <div className="col-span-2">Result Value</div>
                <div className="col-span-2">Unit</div>
                <div className="col-span-3">Reference Range (Optional)</div>
                <div className="col-span-1 text-right">Remove</div>
              </div>

              <div className="space-y-3">
                {manualTests.map((row, index) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#E3DFD5] bg-white p-3 sm:grid-cols-12 sm:items-center sm:border-0 sm:bg-transparent sm:p-0"
                  >
                    <div className="sm:col-span-4">
                      <label
                        htmlFor={`test-name-${row.id}`}
                        className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-widest text-[#5A6C6C] sm:sr-only"
                      >
                        Test Name (Row {index + 1})
                      </label>
                      <input
                        id={`test-name-${row.id}`}
                        type="text"
                        value={row.name}
                        onChange={(e) =>
                          onUpdateManualTest(row.id, 'name', e.target.value)
                        }
                        placeholder="e.g. Hemoglobin"
                        className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3 py-2 text-sm text-[#102424] placeholder:text-[#8E9A97] focus:border-[#133C3E] focus:outline-2 focus:outline-[#133C3E]/20"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor={`test-value-${row.id}`}
                        className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-widest text-[#5A6C6C] sm:sr-only"
                      >
                        Result Value (Row {index + 1})
                      </label>
                      <input
                        id={`test-value-${row.id}`}
                        type="text"
                        value={row.value}
                        onChange={(e) =>
                          onUpdateManualTest(row.id, 'value', e.target.value)
                        }
                        placeholder="12.2"
                        className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#102424] placeholder:font-sans placeholder:text-[#8E9A97] focus:border-[#133C3E] focus:outline-2 focus:outline-[#133C3E]/20"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor={`test-unit-${row.id}`}
                        className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-widest text-[#5A6C6C] sm:sr-only"
                      >
                        Unit (Row {index + 1})
                      </label>
                      <input
                        id={`test-unit-${row.id}`}
                        type="text"
                        value={row.unit}
                        onChange={(e) =>
                          onUpdateManualTest(row.id, 'unit', e.target.value)
                        }
                        placeholder="g/dL"
                        className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3 py-2 text-sm text-[#102424] placeholder:text-[#8E9A97] focus:border-[#133C3E] focus:outline-2 focus:outline-[#133C3E]/20"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`test-range-${row.id}`}
                        className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-widest text-[#5A6C6C] sm:sr-only"
                      >
                        Reference Range (Row {index + 1})
                      </label>
                      <input
                        id={`test-range-${row.id}`}
                        type="text"
                        value={row.referenceRange}
                        onChange={(e) =>
                          onUpdateManualTest(
                            row.id,
                            'referenceRange',
                            e.target.value
                          )
                        }
                        placeholder="13.0 - 17.0"
                        className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#102424] placeholder:font-sans placeholder:text-[#8E9A97] focus:border-[#133C3E] focus:outline-2 focus:outline-[#133C3E]/20"
                      />
                    </div>

                    <div className="flex justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => onRemoveManualRow(row.id)}
                        aria-label={`Remove test row ${index + 1}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E3DFD5] bg-white text-[#5A6C6C] transition-colors duration-120 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E] focus-visible:ring-offset-1"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <motion.button
                  type="button"
                  whileTap={{ y: 1 }}
                  transition={{ duration: 0.12 }}
                  onClick={onAddManualRow}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E3DFD5] bg-white px-3.5 py-2 text-xs font-semibold text-[#102424] shadow-2xs transition-colors duration-120 hover:bg-[#D8E6E0]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Test Row
                </motion.button>

                <motion.button
                  type="button"
                  onClick={onLoadSampleCbc}
                  disabled={isBusy}
                  whileTap={!isBusy ? { y: 1 } : undefined}
                  transition={{ duration: 0.12 }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E3DFD5] bg-white px-3.5 py-2 text-xs font-semibold text-[#102424] shadow-2xs transition-colors duration-120 hover:bg-[#D8E6E0]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E] disabled:opacity-60"
                >
                  <Sparkles
                    className="h-3.5 w-3.5 text-[#133C3E]"
                    aria-hidden="true"
                  />
                  Load Sample CBC Blood Report
                </motion.button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="panel-compare"
              id="panel-compare"
              role="tabpanel"
              aria-labelledby="tab-compare"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="grid grid-cols-1 gap-4 lg:grid-cols-2"
            >
              <CompareReportSlot
                slotId="earlier"
                title="Report 1: Earlier Date"
                subtitle="Baseline or previous lab report"
                state={compareEarlier}
                disabled={isBusy}
                onDateChange={(date) => onCompareDateChange('earlier', date)}
                onModeChange={(mode) => onCompareModeChange('earlier', mode)}
                onFileChange={(file) => onCompareFileChange('earlier', file)}
                onUpdateTest={(id, field, val) =>
                  onCompareUpdateTest('earlier', id, field, val)
                }
                onAddRow={() => onCompareAddRow('earlier')}
                onRemoveRow={(id) => onCompareRemoveRow('earlier', id)}
              />

              <CompareReportSlot
                slotId="newer"
                title="Report 2: Newer Date"
                subtitle="More recent lab report"
                state={compareNewer}
                disabled={isBusy}
                onDateChange={(date) => onCompareDateChange('newer', date)}
                onModeChange={(mode) => onCompareModeChange('newer', mode)}
                onFileChange={(file) => onCompareFileChange('newer', file)}
                onUpdateTest={(id, field, val) =>
                  onCompareUpdateTest('newer', id, field, val)
                }
                onAddRow={() => onCompareAddRow('newer')}
                onRemoveRow={(id) => onCompareRemoveRow('newer', id)}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Progressive Analyzing Feedback (0-1.5s, 1.5-4s, 4s+) */}
        <AnimatePresence>
          {isBusy && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="mt-5 space-y-3 rounded-xl border border-[#E3DFD5] bg-[#F4F2EC] p-4"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {PROGRESS_STAGES.map((stageLabel, idx) => {
                  const isActiveStage = idx === progressStageIdx;
                  const isDoneStage = idx < progressStageIdx;
                  return (
                    <div
                      key={stageLabel}
                      className={`rounded-lg px-2.5 py-1.5 transition-colors ${
                        isActiveStage
                          ? 'bg-white shadow-2xs'
                          : isDoneStage
                            ? 'opacity-80'
                            : 'opacity-45'
                      }`}
                    >
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#133C3E]">
                        STEP 0{idx + 1} / 03
                      </p>
                      <p className="text-xs font-medium text-[#102424]">
                        {stageLabel}
                      </p>
                    </div>
                  );
                })}
              </div>
              <div className="clinical-shimmer h-2 w-full rounded-full" />
              <div className="clinical-shimmer h-2 w-2/3 rounded-full" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom CTA Row (hidden when upload already shows file-selected bar) */}
        {!(activeTab === 'upload' && selectedFile) && (
          <div className="mt-5 flex flex-wrap items-center gap-3 pt-1">
            <motion.button
              type="button"
              onClick={activeTab === 'compare' ? onCompareSubmit : onAnalyze}
              disabled={!canSubmit}
              aria-busy={isBusy}
              whileHover={canSubmit ? { y: -0.5 } : undefined}
              whileTap={canSubmit ? { y: 1 } : undefined}
              transition={{ duration: 0.12 }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#133C3E] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors duration-120 hover:bg-[#1B4D50] active:bg-[#0B2B2C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#E3DFD5] disabled:text-[#8E9A97]"
            >
              {isBusy ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  {activeProgressText}
                </>
              ) : activeTab === 'compare' ? (
                <>
                  <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
                  Compare Reports
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Analyze Report
                </>
              )}
            </motion.button>

            <span className="text-xs text-[#5A6C6C]">
              {activeTab === 'compare'
                ? 'Only matching test names and units are compared numerically.'
                : 'Try a sample to explore the experience.'}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

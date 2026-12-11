'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  FileText,
  GitCompareArrows,
  Globe,
  Info,
  Lock,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import type {
  CompareReportInputState,
  ReportSlotMode,
} from '@/components/CompareReportSlot';
import { ComparisonDashboard } from '@/components/ComparisonDashboard';
import { HeroSampleCard } from '@/components/HeroSampleCard';
import { HowItWorksCard } from '@/components/HowItWorksCard';
import { LanguageSelector } from '@/components/LanguageSelector';
import { MedClearLogo } from '@/components/MedClearLogo';
import { MedicalDisclaimerBanner } from '@/components/MedicalDisclaimerBanner';
import {
  ReportInputPanel,
  type InputTab,
} from '@/components/ReportInputPanel';
import { ResultsDashboard } from '@/components/ResultsDashboard';
import {
  SAMPLE_CBC_TESTS,
  SAMPLE_COMPARISON_REPORTS,
} from '@/data/sampleReport';
import {
  compressImageForUpload,
  IMAGE_RECOMPRESS_THRESHOLD_BYTES,
  parseApiResponseSafe,
  validateUploadPayloadSize,
} from '@/lib/imageCompression';
import { getLanguageOption, type SupportedLanguage } from '@/lib/languages';
import type {
  AnalysisResponse,
  ComparisonResponse,
  ManualTestEntry,
} from '@/types/report';

function createManualRow(idNumber: number): ManualTestEntry {
  return {
    id: `row-${idNumber}`,
    name: '',
    value: '',
    unit: '',
    referenceRange: '',
  };
}

function createEmptyCompareSlot(initialRowId: string): CompareReportInputState {
  return {
    date: '',
    mode: 'manual',
    file: null,
    fileInputKey: 0,
    tests: [
      {
        id: initialRowId,
        name: '',
        value: '',
        unit: '',
        referenceRange: '',
      },
    ],
  };
}

function slotHasData(slot: CompareReportInputState): boolean {
  return (
    slot.date.trim().length > 0 ||
    slot.file !== null ||
    slot.tests.some(
      (row) =>
        row.name.trim().length > 0 ||
        row.value.trim().length > 0 ||
        row.unit.trim().length > 0 ||
        row.referenceRange.trim().length > 0
    )
  );
}

export function MedicalReportExplainer() {
  const nextRowIdRef = useRef(4);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const privacyPopoverRef = useRef<HTMLDivElement>(null);
  const ttsAudioCacheRef = useRef<Map<string, string>>(new Map());

  const [selectedLanguage, setSelectedLanguage] =
    useState<SupportedLanguage>('en');
  const [resultsLanguage, setResultsLanguage] =
    useState<SupportedLanguage>('en');
  const [comparisonLanguage, setComparisonLanguage] =
    useState<SupportedLanguage>('en');
  const [activeTab, setActiveTab] = useState<InputTab>('upload');
  const [lastSingleTab, setLastSingleTab] = useState<'upload' | 'manual'>(
    'upload'
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [manualTests, setManualTests] = useState<ManualTestEntry[]>(() => [
    createManualRow(1),
  ]);
  const [results, setResults] = useState<AnalysisResponse | null>(null);
  const [expandedIndices, setExpandedIndices] = useState<Set<number>>(
    () => new Set()
  );
  const [compareEarlier, setCompareEarlier] = useState<CompareReportInputState>(
    () => createEmptyCompareSlot('row-2')
  );
  const [compareNewer, setCompareNewer] = useState<CompareReportInputState>(
    () => createEmptyCompareSlot('row-3')
  );
  const [comparisonResults, setComparisonResults] =
    useState<ComparisonResponse | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showClearToast, setShowClearToast] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  useEffect(() => {
    const cache = ttsAudioCacheRef.current;
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, []);

  useEffect(() => {
    if (!privacyOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        privacyPopoverRef.current &&
        !privacyPopoverRef.current.contains(event.target as Node)
      ) {
        setPrivacyOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPrivacyOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [privacyOpen]);

  const hasManualInput = manualTests.some(
    (row) =>
      row.name.trim().length > 0 ||
      row.value.trim().length > 0 ||
      row.unit.trim().length > 0 ||
      row.referenceRange.trim().length > 0
  );

  const hasAnyData =
    selectedFile !== null ||
    hasManualInput ||
    results !== null ||
    slotHasData(compareEarlier) ||
    slotHasData(compareNewer) ||
    comparisonResults !== null ||
    errorMessage !== null;

  const isCompareMode = activeTab === 'compare';

  function cancelSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function handleTabSwitch(tab: InputTab) {
    setActiveTab(tab);
    if (tab === 'upload' || tab === 'manual') {
      setLastSingleTab(tab);
    }
    setErrorMessage(null);
  }

  function handleFileChange(file: File | null) {
    setSelectedFile(file);
    setErrorMessage(null);
    if (!file) {
      setFileInputKey((k) => k + 1);
    }
  }

  function handleUpdateManualTest(
    id: string,
    field: keyof Omit<ManualTestEntry, 'id'>,
    value: string
  ) {
    setErrorMessage(null);
    setManualTests((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  }

  function handleAddManualRow() {
    const nextRow = createManualRow(nextRowIdRef.current++);
    setManualTests((prev) => [...prev, nextRow]);
  }

  function handleRemoveManualRow(id: string) {
    const replacementRow = createManualRow(nextRowIdRef.current++);
    setManualTests((prev) => {
      if (prev.length === 1) {
        return [replacementRow];
      }
      return prev.filter((row) => row.id !== id);
    });
  }

  function handleLoadSampleCbc() {
    setManualTests(SAMPLE_CBC_TESTS.map((row) => ({ ...row })));
    handleTabSwitch('manual');
  }

  function updateCompareSlot(
    slot: 'earlier' | 'newer',
    updater: (prev: CompareReportInputState) => CompareReportInputState
  ) {
    setErrorMessage(null);
    if (slot === 'earlier') {
      setCompareEarlier(updater);
    } else {
      setCompareNewer(updater);
    }
  }

  function handleCompareDateChange(slot: 'earlier' | 'newer', date: string) {
    updateCompareSlot(slot, (prev) => ({ ...prev, date }));
  }

  function handleCompareModeChange(
    slot: 'earlier' | 'newer',
    mode: ReportSlotMode
  ) {
    updateCompareSlot(slot, (prev) => ({ ...prev, mode }));
  }

  function handleCompareFileChange(
    slot: 'earlier' | 'newer',
    file: File | null
  ) {
    updateCompareSlot(slot, (prev) => ({
      ...prev,
      file,
      fileInputKey: file ? prev.fileInputKey : prev.fileInputKey + 1,
    }));
  }

  function handleCompareUpdateTest(
    slot: 'earlier' | 'newer',
    id: string,
    field: keyof Omit<ManualTestEntry, 'id'>,
    value: string
  ) {
    updateCompareSlot(slot, (prev) => ({
      ...prev,
      tests: prev.tests.map((row) =>
        row.id === id ? { ...row, [field]: value } : row
      ),
    }));
  }

  function handleCompareAddRow(slot: 'earlier' | 'newer') {
    const nextRow = createManualRow(nextRowIdRef.current++);
    updateCompareSlot(slot, (prev) => ({
      ...prev,
      tests: [...prev.tests, nextRow],
    }));
  }

  function handleCompareRemoveRow(slot: 'earlier' | 'newer', id: string) {
    const replacementRow = createManualRow(nextRowIdRef.current++);
    updateCompareSlot(slot, (prev) => ({
      ...prev,
      tests:
        prev.tests.length === 1
          ? [replacementRow]
          : prev.tests.filter((row) => row.id !== id),
    }));
  }

  function handleLoadSampleComparison() {
    setCompareEarlier((prev) => ({
      date: SAMPLE_COMPARISON_REPORTS.earlierDate,
      mode: 'manual',
      file: null,
      fileInputKey: prev.fileInputKey + 1,
      tests: SAMPLE_COMPARISON_REPORTS.earlierTests.map((row) => ({ ...row })),
    }));
    setCompareNewer((prev) => ({
      date: SAMPLE_COMPARISON_REPORTS.newerDate,
      mode: 'manual',
      file: null,
      fileInputKey: prev.fileInputKey + 1,
      tests: SAMPLE_COMPARISON_REPORTS.newerTests.map((row) => ({ ...row })),
    }));
    handleTabSwitch('compare');
  }

  function handleDeleteAllData() {
    cancelSpeech();
    for (const url of ttsAudioCacheRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    ttsAudioCacheRef.current.clear();

    const resetRow = createManualRow(nextRowIdRef.current++);
    const resetEarlierId = `row-${nextRowIdRef.current++}`;
    const resetNewerId = `row-${nextRowIdRef.current++}`;

    setSelectedFile(null);
    setFileInputKey((k) => k + 1);
    setManualTests([resetRow]);
    setResults(null);
    setExpandedIndices(new Set());
    setCompareEarlier((prev) => ({
      ...createEmptyCompareSlot(resetEarlierId),
      fileInputKey: prev.fileInputKey + 1,
    }));
    setCompareNewer((prev) => ({
      ...createEmptyCompareSlot(resetNewerId),
      fileInputKey: prev.fileInputKey + 1,
    }));
    setComparisonResults(null);
    setErrorMessage(null);
    setShowClearToast(true);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setShowClearToast(false);
    }, 4000);
  }

  function handleToggleRow(index: number) {
    setExpandedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }

  function handleExpandAll() {
    if (!results) return;
    setExpandedIndices(new Set(results.tests.map((_, idx) => idx)));
  }

  function handleCollapseAll() {
    setExpandedIndices(new Set());
  }

  async function handleAnalyze() {
    cancelSpeech();
    setIsAnalyzing(true);
    setErrorMessage(null);
    const targetLanguage = selectedLanguage;

    try {
      let response: Response;

      if (activeTab === 'upload') {
        if (!selectedFile) {
          setErrorMessage('Please select a PDF or image lab report first.');
          setIsAnalyzing(false);
          return;
        }
        const uploadFile =
          selectedFile.type.toLowerCase().startsWith('image/') &&
          selectedFile.size > IMAGE_RECOMPRESS_THRESHOLD_BYTES
            ? await compressImageForUpload(selectedFile)
            : selectedFile;
        const sizeValidation = validateUploadPayloadSize(uploadFile);
        if (!sizeValidation.valid) {
          setErrorMessage(sizeValidation.error);
          setIsAnalyzing(false);
          return;
        }
        const formData = new FormData();
        formData.append('file', uploadFile);
        formData.append('language', targetLanguage);
        response = await fetch('/api/analyze', {
          method: 'POST',
          body: formData,
        });
      } else {
        const filledRows = manualTests.filter(
          (row) => row.name.trim().length > 0 && row.value.trim().length > 0
        );
        if (filledRows.length === 0) {
          setErrorMessage(
            'Please enter at least one test with both a Test Name and Result.'
          );
          setIsAnalyzing(false);
          return;
        }
        response = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tests: filledRows,
            language: targetLanguage,
          }),
        });
      }

      const parsedResult = await parseApiResponseSafe<AnalysisResponse>(
        response,
        'Unable to analyze the lab report. Please try again.'
      );

      if (!parsedResult.ok) {
        setErrorMessage(parsedResult.error);
        return;
      }

      const data = parsedResult.data;
      setResults(data);
      setResultsLanguage(targetLanguage);

      const defaultExpanded = new Set<number>();
      data.tests.forEach((test, idx) => {
        if (test.status === 'out_of_range') {
          defaultExpanded.add(idx);
        }
      });
      if (defaultExpanded.size === 0 && data.tests.length > 0) {
        defaultExpanded.add(0);
      }
      setExpandedIndices(defaultExpanded);
    } catch {
      setErrorMessage(
        'A network error occurred while contacting the analyzer. Please try again.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function handleCompareSubmit() {
    cancelSpeech();
    setErrorMessage(null);

    if (!compareEarlier.date || !compareNewer.date) {
      setErrorMessage(
        'Please select dates for both Report 1 (Earlier Date) and Report 2 (Newer Date).'
      );
      return;
    }

    if (compareEarlier.date > compareNewer.date) {
      setErrorMessage(
        'Report 1 (Earlier Date) must be on or before Report 2 (Newer Date).'
      );
      return;
    }

    setIsComparing(true);
    const targetLanguage = selectedLanguage;

    try {
      const formData = new FormData();
      formData.append('earlierDate', compareEarlier.date);
      formData.append('newerDate', compareNewer.date);
      formData.append('language', targetLanguage);

      formData.append('earlierMode', compareEarlier.mode);
      if (compareEarlier.mode === 'upload') {
        if (!compareEarlier.file) {
          setErrorMessage('Please select a file for Report 1 (Earlier Date).');
          setIsComparing(false);
          return;
        }
        const earlierFile =
          compareEarlier.file.type.toLowerCase().startsWith('image/') &&
          compareEarlier.file.size > IMAGE_RECOMPRESS_THRESHOLD_BYTES
            ? await compressImageForUpload(compareEarlier.file)
            : compareEarlier.file;
        const sizeCheck = validateUploadPayloadSize(earlierFile);
        if (!sizeCheck.valid) {
          setErrorMessage(sizeCheck.error);
          setIsComparing(false);
          return;
        }
        formData.append('earlierFile', earlierFile);
      } else {
        formData.append('earlierTests', JSON.stringify(compareEarlier.tests));
      }

      formData.append('newerMode', compareNewer.mode);
      if (compareNewer.mode === 'upload') {
        if (!compareNewer.file) {
          setErrorMessage('Please select a file for Report 2 (Newer Date).');
          setIsComparing(false);
          return;
        }
        const newerFile =
          compareNewer.file.type.toLowerCase().startsWith('image/') &&
          compareNewer.file.size > IMAGE_RECOMPRESS_THRESHOLD_BYTES
            ? await compressImageForUpload(compareNewer.file)
            : compareNewer.file;
        const sizeCheck = validateUploadPayloadSize(newerFile);
        if (!sizeCheck.valid) {
          setErrorMessage(sizeCheck.error);
          setIsComparing(false);
          return;
        }
        formData.append('newerFile', newerFile);
      } else {
        formData.append('newerTests', JSON.stringify(compareNewer.tests));
      }

      const response = await fetch('/api/compare', {
        method: 'POST',
        body: formData,
      });

      const parsedResult = await parseApiResponseSafe<ComparisonResponse>(
        response,
        'Unable to compare the lab reports. Please try again.'
      );

      if (!parsedResult.ok) {
        setErrorMessage(parsedResult.error);
        return;
      }

      setComparisonResults(parsedResult.data);
      setComparisonLanguage(targetLanguage);
    } catch {
      setErrorMessage(
        'A network error occurred while comparing your reports. Please try again.'
      );
    } finally {
      setIsComparing(false);
    }
  }

  async function handleRetranslateResults(
    overrideLanguage?: SupportedLanguage
  ) {
    if (!results) return;
    cancelSpeech();
    setIsTranslating(true);
    setErrorMessage(null);
    const targetLanguage = overrideLanguage ?? selectedLanguage;

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          existingAnalysis: results,
          language: targetLanguage,
        }),
      });

      const parsedResult = await parseApiResponseSafe<AnalysisResponse>(
        response,
        'Unable to translate the displayed results. Please try again.'
      );

      if (!parsedResult.ok) {
        setErrorMessage(parsedResult.error);
        return;
      }

      setResults(parsedResult.data);
      setResultsLanguage(targetLanguage);
    } catch {
      setErrorMessage(
        'A network error occurred while translating your results. Please try again.'
      );
    } finally {
      setIsTranslating(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-[#F4F2EC]">
        {/* Deep Forest-Teal Hero & Navigation Shell */}
        <div className="no-print bg-gradient-to-b from-[#0B2B2C] via-[#0F3537] to-[#133C3E] pb-14 text-white">
          {/* Top Navigation Bar */}
          <header className="mx-auto flex max-w-6xl flex-col gap-3 px-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 backdrop-blur-xs">
                <MedClearLogo />
              </div>
              <div>
                <p className="font-serif text-lg leading-tight font-medium tracking-tight text-[#FFFFFF]">
                  MedClear <span className="text-[#EAF77B]">AI</span>
                </p>
                <p className="text-xs text-[#94B4B5]">
                  Lab reports, in plain language
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <LanguageSelector
                id="header-language-select"
                value={selectedLanguage}
                onChange={setSelectedLanguage}
                disabled={isAnalyzing || isTranslating || isComparing}
                variant="hero"
              />

              {/* Privacy Pill with Interactive Popover */}
              <div ref={privacyPopoverRef} className="relative">
                <motion.button
                  type="button"
                  aria-expanded={privacyOpen}
                  aria-controls="privacy-session-popover"
                  onClick={() => setPrivacyOpen((prev) => !prev)}
                  whileHover={{ y: -0.5 }}
                  whileTap={{ y: 1 }}
                  transition={{ duration: 0.12 }}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white transition-colors duration-120 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:text-sm"
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-emerald-400"
                  />
                  <span>Processed in-memory only &bull; No server storage</span>
                  <Info
                    className="h-3.5 w-3.5 text-[#94B4B5]"
                    aria-hidden="true"
                  />
                </motion.button>

                <AnimatePresence>
                  {privacyOpen && (
                    <motion.div
                      id="privacy-session-popover"
                      role="dialog"
                      aria-label="Session privacy details"
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.97 }}
                      transition={{ duration: 0.14 }}
                      className="absolute right-0 z-50 mt-2 w-80 origin-top-right rounded-2xl border border-[#E3DFD5] bg-white p-4 text-[#102424] shadow-xl"
                    >
                      <div className="flex items-center gap-2 font-semibold text-[#133C3E]">
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        <span className="text-sm">
                          Your report stays in this session
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#4E6161]">
                        Files are processed in memory and deleted on refresh or
                        when you click Delete All Data. Nothing is saved to a
                        server.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Delete All Data Pill */}
              <motion.button
                type="button"
                onClick={handleDeleteAllData}
                disabled={!hasAnyData}
                whileHover={hasAnyData ? { y: -0.5 } : undefined}
                whileTap={hasAnyData ? { y: 1 } : undefined}
                transition={{ duration: 0.12 }}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white transition-colors duration-120 hover:border-rose-300/40 hover:bg-rose-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete All Data</span>
              </motion.button>
            </div>
          </header>

          {/* Persistent Medical Disclaimer Banner */}
          <MedicalDisclaimerBanner />

          {/* 2-Column Hero Split (~58% left / ~42% right) */}
          <div className="mx-auto mt-7 grid max-w-6xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-7">
              <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-widest text-[#7FB3B5]">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                Private &middot; Plain-Language &middot; Doctor-Ready
              </p>

              <h1 className="mt-3 font-serif text-4xl font-normal leading-[1.08] tracking-tight text-white lg:text-5xl">
                Your lab report, finally in{' '}
                <span className="text-[#EAF77B]">plain language.</span>
              </h1>

              <p className="mt-4 max-w-lg text-base leading-relaxed text-[#B4CECF]">
                Upload a report or type in your results. Get a clear explanation
                and a list of questions to bring to your doctor.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-y-2 text-xs font-medium text-[#CBE0E0] sm:text-sm">
                <span className="inline-flex items-center gap-1.5 pr-4">
                  <Check className="h-3.5 w-3.5 text-[#EAF77B]" aria-hidden="true" />
                  No account needed
                </span>
                <span className="inline-flex items-center gap-1.5 border-l border-white/15 px-4">
                  <Lock className="h-3.5 w-3.5 text-[#94B4B5]" aria-hidden="true" />
                  Nothing stored on a server
                </span>
                <span className="inline-flex items-center gap-1.5 border-l border-white/15 pl-4">
                  <Globe className="h-3.5 w-3.5 text-[#94B4B5]" aria-hidden="true" />
                  English, हिन्दी, বাংলা
                </span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <HeroSampleCard />
            </div>
          </div>
        </div>

        {/* Main Workspace on #F4F2EC Paper Canvas */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-12 sm:px-6">
          {/* Mode Switcher Segmented Pill anchored at dark-to-paper transition */}
          <div className="no-print -mt-6 mb-6 flex justify-start">
            <div
              role="tablist"
              aria-label="Workspace mode"
              className="inline-flex rounded-xl border border-[#D8D3C7] bg-[#E5E2D9] p-1 shadow-sm"
            >
              {[
                {
                  id: 'single' as const,
                  label: 'Single Report Explainer',
                  Icon: FileText,
                  isActive: !isCompareMode,
                  onSelect: () => handleTabSwitch(lastSingleTab),
                },
                {
                  id: 'compare' as const,
                  label: 'Compare Reports',
                  Icon: GitCompareArrows,
                  isActive: isCompareMode,
                  onSelect: () => handleTabSwitch('compare'),
                },
              ].map(({ id, label, Icon, isActive, onSelect }) => (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={onSelect}
                  className={`relative flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors duration-120 sm:text-sm ${
                    isActive
                      ? 'text-[#102424]'
                      : 'text-[#5A6C6C] hover:text-[#102424]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="workspace-mode-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                      className="absolute inset-0 rounded-lg bg-white shadow-xs"
                    />
                  )}
                  <Icon
                    className="relative z-10 h-4 w-4 text-[#133C3E]"
                    aria-hidden="true"
                  />
                  <span className="relative z-10">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            {isCompareMode ? (
              <ReportInputPanel
                activeTab={activeTab}
                onTabChange={handleTabSwitch}
                selectedLanguage={selectedLanguage}
                onLanguageChange={setSelectedLanguage}
                selectedFile={selectedFile}
                onFileChange={handleFileChange}
                fileInputKey={fileInputKey}
                manualTests={manualTests}
                onUpdateManualTest={handleUpdateManualTest}
                onAddManualRow={handleAddManualRow}
                onRemoveManualRow={handleRemoveManualRow}
                onLoadSampleCbc={handleLoadSampleCbc}
                onAnalyze={handleAnalyze}
                isAnalyzing={isAnalyzing || isTranslating}
                compareEarlier={compareEarlier}
                compareNewer={compareNewer}
                onCompareDateChange={handleCompareDateChange}
                onCompareModeChange={handleCompareModeChange}
                onCompareFileChange={handleCompareFileChange}
                onCompareUpdateTest={handleCompareUpdateTest}
                onCompareAddRow={handleCompareAddRow}
                onCompareRemoveRow={handleCompareRemoveRow}
                onLoadSampleComparison={handleLoadSampleComparison}
                onCompareSubmit={handleCompareSubmit}
                isComparing={isComparing}
              />
            ) : (
              <div className="no-print grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <ReportInputPanel
                    activeTab={activeTab}
                    onTabChange={handleTabSwitch}
                    selectedLanguage={selectedLanguage}
                    onLanguageChange={setSelectedLanguage}
                    selectedFile={selectedFile}
                    onFileChange={handleFileChange}
                    fileInputKey={fileInputKey}
                    manualTests={manualTests}
                    onUpdateManualTest={handleUpdateManualTest}
                    onAddManualRow={handleAddManualRow}
                    onRemoveManualRow={handleRemoveManualRow}
                    onLoadSampleCbc={handleLoadSampleCbc}
                    onAnalyze={handleAnalyze}
                    isAnalyzing={isAnalyzing || isTranslating}
                    compareEarlier={compareEarlier}
                    compareNewer={compareNewer}
                    onCompareDateChange={handleCompareDateChange}
                    onCompareModeChange={handleCompareModeChange}
                    onCompareFileChange={handleCompareFileChange}
                    onCompareUpdateTest={handleCompareUpdateTest}
                    onCompareAddRow={handleCompareAddRow}
                    onCompareRemoveRow={handleCompareRemoveRow}
                    onLoadSampleComparison={handleLoadSampleComparison}
                    onCompareSubmit={handleCompareSubmit}
                    isComparing={isComparing}
                  />
                </div>
                <div className="lg:col-span-5">
                  <HowItWorksCard />
                </div>
              </div>
            )}

            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="sr-only"
            >
              {isAnalyzing
                ? 'Analyzing lab report...'
                : isTranslating
                  ? 'Translating lab report explanation...'
                  : isComparing
                    ? 'Comparing lab reports...'
                    : isCompareMode && comparisonResults
                      ? `Comparison ready in ${getLanguageOption(comparisonLanguage).label} with ${comparisonResults.matchedTests.length} matched tests.`
                      : !isCompareMode && results
                        ? `Lab report explanation ready in ${getLanguageOption(resultsLanguage).label} with ${results.tests.length} test results.`
                        : ''}
            </div>

            <AnimatePresence>
              {errorMessage && (
                <motion.div
                  role="alert"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="no-print flex items-start gap-3 rounded-2xl border border-[#E5A5A5] bg-[#FDECEC] px-4 py-3.5 text-sm text-rose-900"
                >
                  <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0 text-rose-700"
                    aria-hidden="true"
                  />
                  <p>{errorMessage}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {isCompareMode && comparisonResults && (
              <ComparisonDashboard
                comparison={comparisonResults}
                comparisonLanguage={comparisonLanguage}
                audioCacheRef={ttsAudioCacheRef}
              />
            )}

            {!isCompareMode && results && (
              <ResultsDashboard
                results={results}
                resultsLanguage={resultsLanguage}
                selectedLanguage={selectedLanguage}
                isTranslating={isTranslating}
                onRetranslate={handleRetranslateResults}
                onLanguageChangeAndRetranslate={(newLang) => {
                  setSelectedLanguage(newLang);
                  if (newLang !== resultsLanguage) {
                    void handleRetranslateResults(newLang);
                  } else {
                    cancelSpeech();
                  }
                }}
                expandedIndices={expandedIndices}
                onToggleRow={handleToggleRow}
                onExpandAll={handleExpandAll}
                onCollapseAll={handleCollapseAll}
                audioCacheRef={ttsAudioCacheRef}
              />
            )}
          </div>
        </main>

        <footer className="no-print border-t border-[#E3DFD5] bg-[#FAF9F6]">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-4 text-center text-xs text-[#4E6161] sm:flex-row sm:px-6">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C6D8CE] bg-[#D8E6E0]/60 px-2.5 py-0.5 font-medium text-[#133C3E]">
                <Lock className="h-3 w-3 text-[#133C3E]" aria-hidden="true" />
                Processed in-memory only &bull; No server storage
              </span>
              <span>
                Uploaded files and values are never saved to disk or databases.
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#5A6C6C]">
              MedClear AI &middot; Clinical Clarity
            </span>
          </div>
        </footer>

        {/* Dark Ink Confirmation Toast */}
        <AnimatePresence>
          {showClearToast && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              className="no-print fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-3 rounded-xl bg-[#102424] px-4 py-3 text-sm font-medium text-white shadow-xl"
            >
              <Check
                className="h-4.5 w-4.5 shrink-0 text-emerald-300"
                aria-hidden="true"
              />
              <span>All report data permanently cleared from this session.</span>
              <button
                type="button"
                onClick={() => setShowClearToast(false)}
                aria-label="Dismiss notification"
                className="rounded-lg p-1 text-[#94B4B5] transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

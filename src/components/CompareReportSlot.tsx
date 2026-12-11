'use client';

import { useRef } from 'react';
import { Calendar, FileText, Plus, Trash2, Upload, X } from 'lucide-react';
import { motion } from 'motion/react';
import { compressImageForUpload } from '@/lib/imageCompression';
import type { ManualTestEntry } from '@/types/report';

export type ReportSlotMode = 'upload' | 'manual';

export interface CompareReportInputState {
  date: string;
  mode: ReportSlotMode;
  file: File | null;
  fileInputKey: number;
  tests: ManualTestEntry[];
}

interface CompareReportSlotProps {
  slotId: 'earlier' | 'newer';
  title: string;
  subtitle: string;
  state: CompareReportInputState;
  onDateChange: (date: string) => void;
  onModeChange: (mode: ReportSlotMode) => void;
  onFileChange: (file: File | null) => void;
  onUpdateTest: (
    id: string,
    field: keyof Omit<ManualTestEntry, 'id'>,
    value: string
  ) => void;
  onAddRow: () => void;
  onRemoveRow: (id: string) => void;
  disabled?: boolean;
}

export function CompareReportSlot({
  slotId,
  title,
  subtitle,
  state,
  onDateChange,
  onModeChange,
  onFileChange,
  onUpdateTest,
  onAddRow,
  onRemoveRow,
  disabled = false,
}: CompareReportSlotProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-col rounded-2xl border border-[#E3DFD5] bg-[#F4F2EC]/70 p-4">
      <div className="flex flex-col gap-3 border-b border-[#E3DFD5] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-serif text-lg font-normal text-[#102424]">
            {title}
          </h3>
          <p className="text-xs text-[#4E6161]">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor={`compare-date-${slotId}`}
            className="flex items-center gap-1 text-xs font-medium text-[#4E6161]"
          >
            <Calendar className="h-3.5 w-3.5 text-[#133C3E]" aria-hidden="true" />
            <span>Date</span>
          </label>
          <input
            id={`compare-date-${slotId}`}
            type="date"
            value={state.date}
            disabled={disabled}
            onChange={(e) => onDateChange(e.target.value)}
            className="rounded-lg border border-[#E3DFD5] bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-[#102424] focus:border-[#133C3E] focus:outline-2 focus:outline-[#133C3E]/20 disabled:bg-[#ECE8DE]"
          />
        </div>
      </div>

      {/* Slot Input Mode Switcher */}
      <div
        role="group"
        aria-label={`${title} input mode`}
        className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-[#E3DFD5] bg-[#E5E2D9] p-1"
      >
        {(['upload', 'manual'] as const).map((modeOption) => {
          const isActive = state.mode === modeOption;
          const Icon = modeOption === 'upload' ? Upload : FileText;
          const label = modeOption === 'upload' ? 'Upload File' : 'Manual Entry';

          return (
            <button
              key={modeOption}
              type="button"
              disabled={disabled}
              onClick={() => onModeChange(modeOption)}
              className={`relative flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-120 ${
                isActive
                  ? 'text-[#102424]'
                  : 'text-[#5A6C6C] hover:text-[#102424]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={`compare-slot-mode-${slotId}`}
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  className="absolute inset-0 rounded-lg bg-white shadow-xs"
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex-1">
        {state.mode === 'upload' ? (
          <div className="space-y-3">
            <input
              key={state.fileInputKey}
              ref={fileInputRef}
              id={`compare-file-${slotId}`}
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              aria-label={`Upload lab report file for ${title}`}
              disabled={disabled}
              onChange={async (e) => {
                const f = e.target.files?.[0] ?? null;
                if (f && f.type.toLowerCase().startsWith('image/')) {
                  const compressed = await compressImageForUpload(f);
                  onFileChange(compressed);
                } else {
                  onFileChange(f);
                }
              }}
              className="sr-only"
            />

            <div className="rounded-xl border border-dashed border-[#D6D3C9] bg-[#FAF9F6] p-4 text-center">
              <p className="text-xs font-medium text-[#4E6161]">
                Upload PDF, PNG, JPG, or WEBP (max 10 MB)
              </p>
              <motion.button
                type="button"
                disabled={disabled}
                whileTap={{ y: 1 }}
                transition={{ duration: 0.12 }}
                onClick={() => fileInputRef.current?.click()}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#E3DFD5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#102424] transition-colors duration-120 hover:bg-[#D8E6E0]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#133C3E]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Select Report File
              </motion.button>
            </div>

            {state.file && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#C6D8CE] bg-white px-3 py-2 shadow-2xs">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText
                    className="h-4 w-4 shrink-0 text-[#133C3E]"
                    aria-hidden="true"
                  />
                  <span className="truncate font-mono text-xs font-semibold text-[#102424]">
                    {state.file.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onFileChange(null)}
                  aria-label={`Remove ${state.file.name}`}
                  className="rounded-lg p-1 text-[#5A6C6C] hover:bg-[#F4F2EC] hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {state.tests.map((row, idx) => (
              <div
                key={row.id}
                className="grid grid-cols-12 items-center gap-1.5 rounded-xl border border-[#E3DFD5] bg-white p-2"
              >
                <div className="col-span-12 sm:col-span-4">
                  <label
                    htmlFor={`cmp-${slotId}-name-${row.id}`}
                    className="sr-only"
                  >
                    Test Name (Row {idx + 1})
                  </label>
                  <input
                    id={`cmp-${slotId}-name-${row.id}`}
                    type="text"
                    value={row.name}
                    disabled={disabled}
                    onChange={(e) => onUpdateTest(row.id, 'name', e.target.value)}
                    placeholder="Test Name"
                    className="w-full rounded-lg border border-[#E3DFD5] bg-[#FAF9F6] px-2 py-1 text-xs text-[#102424] placeholder:text-[#8E9A97] focus:border-[#133C3E] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="col-span-4 sm:col-span-2">
                  <label
                    htmlFor={`cmp-${slotId}-val-${row.id}`}
                    className="sr-only"
                  >
                    Result (Row {idx + 1})
                  </label>
                  <input
                    id={`cmp-${slotId}-val-${row.id}`}
                    type="text"
                    value={row.value}
                    disabled={disabled}
                    onChange={(e) => onUpdateTest(row.id, 'value', e.target.value)}
                    placeholder="Result"
                    className="w-full rounded-lg border border-[#E3DFD5] bg-[#FAF9F6] px-2 py-1 font-mono text-xs tabular-nums text-[#102424] placeholder:font-sans placeholder:text-[#8E9A97] focus:border-[#133C3E] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="col-span-4 sm:col-span-2">
                  <label
                    htmlFor={`cmp-${slotId}-unit-${row.id}`}
                    className="sr-only"
                  >
                    Unit (Row {idx + 1})
                  </label>
                  <input
                    id={`cmp-${slotId}-unit-${row.id}`}
                    type="text"
                    value={row.unit}
                    disabled={disabled}
                    onChange={(e) => onUpdateTest(row.id, 'unit', e.target.value)}
                    placeholder="Unit"
                    className="w-full rounded-lg border border-[#E3DFD5] bg-[#FAF9F6] px-2 py-1 text-xs text-[#102424] placeholder:text-[#8E9A97] focus:border-[#133C3E] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="col-span-3 sm:col-span-3">
                  <label
                    htmlFor={`cmp-${slotId}-range-${row.id}`}
                    className="sr-only"
                  >
                    Reference Range (Row {idx + 1})
                  </label>
                  <input
                    id={`cmp-${slotId}-range-${row.id}`}
                    type="text"
                    value={row.referenceRange}
                    disabled={disabled}
                    onChange={(e) =>
                      onUpdateTest(row.id, 'referenceRange', e.target.value)
                    }
                    placeholder="Ref Range"
                    className="w-full rounded-lg border border-[#E3DFD5] bg-[#FAF9F6] px-2 py-1 font-mono text-xs tabular-nums text-[#102424] placeholder:font-sans placeholder:text-[#8E9A97] focus:border-[#133C3E] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRemoveRow(row.id)}
                    aria-label={`Remove row ${idx + 1} from ${title}`}
                    className="rounded-lg p-1 text-[#8E9A97] hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}

            <motion.button
              type="button"
              disabled={disabled}
              whileTap={{ y: 1 }}
              transition={{ duration: 0.12 }}
              onClick={onAddRow}
              className="inline-flex items-center gap-1 rounded-full border border-[#E3DFD5] bg-white px-3 py-1.5 text-xs font-medium text-[#102424] transition-colors duration-120 hover:bg-[#D8E6E0]/40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Test
            </motion.button>
          </div>
        )}
      </div>
    </div>
  );
}

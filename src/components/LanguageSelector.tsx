'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  getLanguageOption,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@/lib/languages';

interface LanguageSelectorProps {
  id: string;
  value: SupportedLanguage;
  onChange: (language: SupportedLanguage) => void;
  disabled?: boolean;
  variant?: 'hero' | 'surface';
}

export function LanguageSelector({
  id,
  value,
  onChange,
  disabled = false,
  variant = 'hero',
}: LanguageSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const currentOption = getLanguageOption(value);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const isHero = variant === 'hero';

  return (
    <div ref={containerRef} className="relative">
      <motion.button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Select report language (current: ${currentOption.label})`}
        onClick={() => setOpen((prev) => !prev)}
        whileHover={!disabled ? { y: -0.5 } : undefined}
        whileTap={!disabled ? { y: 1 } : undefined}
        transition={{ duration: 0.12 }}
        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
          isHero
            ? 'border-white/15 bg-white/10 text-white hover:bg-white/15 focus-visible:ring-white'
            : 'border-[#E3DFD5] bg-[#FAF9F6] text-[#102424] hover:bg-[#D8E6E0]/50 focus-visible:ring-[#133C3E]'
        }`}
      >
        <Globe
          className={`h-4 w-4 ${isHero ? 'text-[#94B4B5]' : 'text-[#133C3E]'}`}
          aria-hidden="true"
        />
        <span>{currentOption.label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          } ${isHero ? 'text-white/75' : 'text-[#5A6C6C]'}`}
          aria-hidden="true"
        />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label="Report language"
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className="absolute right-0 z-50 mt-2 w-52 origin-top-right rounded-2xl border border-[#E3DFD5] bg-white p-1.5 text-[#102424] shadow-xl"
          >
            <div className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#5A6C6C]">
              <Globe className="h-3.5 w-3.5 text-[#133C3E]" aria-hidden="true" />
              <span>Report language</span>
            </div>

            <div className="space-y-0.5">
              {SUPPORTED_LANGUAGES.map((lang) => {
                const isSelected = lang.code === value;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(lang.code);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E] ${
                      isSelected
                        ? 'bg-[#F4F2EC] font-semibold text-[#133C3E]'
                        : 'font-medium text-[#102424] hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <span>
                      {lang.label}{' '}
                      {lang.code !== 'en' && (
                        <span className="ml-1 text-xs font-normal text-[#5A6C6C]">
                          ({lang.nativeLabel.split(' ')[0]})
                        </span>
                      )}
                    </span>
                    {isSelected && (
                      <Check
                        className="h-4 w-4 text-[#133C3E]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

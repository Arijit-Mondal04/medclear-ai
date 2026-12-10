'use client';

import { Loader2, Square, Volume2 } from 'lucide-react';
import { motion } from 'motion/react';
import type { ReadAloudStatus } from '@/hooks/useReadAloud';

interface ReadAloudButtonProps {
  status: ReadAloudStatus;
  onClick: () => void;
  size?: 'sm' | 'md';
}

export function ReadAloudButton({
  status,
  onClick,
  size = 'md',
}: ReadAloudButtonProps) {
  const isPlaying = status === 'playing';
  const isLoading = status === 'loading';
  const isActive = isPlaying || isLoading;

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-pressed={isActive}
      aria-busy={isLoading}
      aria-label={
        isLoading
          ? 'Generating audio'
          : isPlaying
            ? 'Stop reading aloud'
            : 'Read summary aloud'
      }
      whileHover={{ y: -0.5 }}
      whileTap={{ y: 1 }}
      transition={{ duration: 0.12 }}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border font-semibold transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133C3E] focus-visible:ring-offset-2 ${
        size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
      } ${
        isPlaying
          ? 'border-[#133C3E] bg-[#E6F2F1] text-[#133C3E]'
          : isLoading
            ? 'border-[#C6D8CE] bg-[#F4F2EC] text-[#4E6161]'
            : 'border-[#E3DFD5] bg-white text-[#102424] hover:bg-[#F4F2EC]'
      }`}
    >
      {isLoading ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>Generating audio...</span>
        </>
      ) : isPlaying ? (
        <>
          <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          <span>Stop</span>
        </>
      ) : (
        <>
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Read Aloud</span>
        </>
      )}
    </motion.button>
  );
}

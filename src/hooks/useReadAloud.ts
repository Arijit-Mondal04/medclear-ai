'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { SupportedLanguage } from '@/lib/languages';

export type ReadAloudStatus = 'idle' | 'loading' | 'playing';

const TTS_TIMEOUT_MS = 15000;
const MAX_TTS_CHARS = 1200;
const MAX_SPEECH_CHUNK_CHARS = 155;
const CHROMIUM_CANCEL_DELAY_MS = 80;

function hashText(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export function truncateForTts(text: string, maxChars = MAX_TTS_CHARS): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxChars) {
    return normalized;
  }
  const sliced = normalized.slice(0, maxChars - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > maxChars * 0.7 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function chunkTextForSpeech(
  rawText: string,
  maxLen = MAX_SPEECH_CHUNK_CHARS
): string[] {
  const lines = rawText
    .split(/\r?\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const chunks: string[] = [];

  for (const line of lines) {
    const words = line.split(' ');
    let current = '';

    for (const word of words) {
      if (!word) continue;

      if (word.length > maxLen) {
        if (current) {
          chunks.push(current);
          current = '';
        }
        for (let i = 0; i < word.length; i += maxLen) {
          chunks.push(word.slice(i, i + maxLen));
        }
        continue;
      }

      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > maxLen) {
        if (current) chunks.push(current);
        current = word;
      } else {
        current = candidate;
      }

      const endsWithSentenceMark =
        /[।?!]$/.test(word) || (/\.$/.test(word) && !/^\d+\.$/.test(word));

      if (endsWithSentenceMark && current) {
        chunks.push(current);
        current = '';
      }
    }

    if (current) {
      chunks.push(current);
    }
  }

  return chunks;
}

function findLocalMatchingVoice(
  voices: SpeechSynthesisVoice[],
  locale: string
): SpeechSynthesisVoice | undefined {
  // Only select a local OS voice (localService === true) matching utterance.lang;
  // otherwise return undefined so utterance.voice stays unset and OS uses its default.
  const localVoices = voices.filter((v) => v.localService === true);
  if (localVoices.length === 0) return undefined;

  const lowerLocale = locale.toLowerCase();
  const langPrefix = lowerLocale.split('-')[0];

  const exactMatch = localVoices.find(
    (v) => v.lang.toLowerCase() === lowerLocale
  );
  if (exactMatch) return exactMatch;

  return localVoices.find((v) =>
    v.lang.toLowerCase().startsWith(`${langPrefix}-`) ||
    v.lang.toLowerCase() === langPrefix
  );
}

export function useReadAloud(
  reportData: unknown,
  locale: string,
  language: SupportedLanguage,
  externalCacheRef?: RefObject<Map<string, string>>
) {
  const [speechState, setSpeechState] = useState<{
    section: string;
    status: Exclude<ReadAloudStatus, 'idle'>;
    reportData: unknown;
    language: SupportedLanguage;
  } | null>(null);

  const internalCacheRef = useRef<Map<string, string>>(new Map());
  const cacheRef = externalCacheRef ?? internalCacheRef;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechStartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const cleanupMedia = useCallback(() => {
    if (speechStartTimerRef.current) {
      clearTimeout(speechStartTimerRef.current);
      speechStartTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (activeUtteranceRef.current) {
      activeUtteranceRef.current.onend = null;
      activeUtteranceRef.current.onerror = null;
      activeUtteranceRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  // Only cancel media when reportData or language changes, or on unmount
  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      cleanupMedia();
    };
  }, [cleanupMedia, reportData, language]);

  // Revoke internally managed cache URLs on unmount if no external cache ref is supplied
  useEffect(() => {
    const ownedCache = internalCacheRef.current;
    return () => {
      for (const url of ownedCache.values()) {
        URL.revokeObjectURL(url);
      }
      ownedCache.clear();
    };
  }, []);

  const stop = useCallback(() => {
    requestIdRef.current += 1;
    cleanupMedia();
    setSpeechState(null);
  }, [cleanupMedia]);

  const activeSection =
    speechState &&
    speechState.reportData === reportData &&
    speechState.language === language
      ? speechState.section
      : null;
  const activeStatus: ReadAloudStatus =
    activeSection && speechState ? speechState.status : 'idle';

  const toggle = useCallback(
    async (section: string, rawText: string) => {
      const text = truncateForTts(rawText);
      if (!text) return;

      if (activeSection === section && activeStatus !== 'idle') {
        stop();
        return;
      }

      // Synchronous gesture unlock before any await
      cleanupMedia();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.resume();
      }

      const currentRequestId = ++requestIdRef.current;
      const cacheKey = `${language}:${hashText(text)}`;

      const playBrowserBackup = () => {
        if (requestIdRef.current !== currentRequestId) return;
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          setSpeechState(null);
          return;
        }

        const synth = window.speechSynthesis;
        const chunks = chunkTextForSpeech(rawText);
        if (chunks.length === 0) {
          setSpeechState(null);
          return;
        }

        const speakChunk = (chunkIndex: number) => {
          if (requestIdRef.current !== currentRequestId) return;
          if (chunkIndex >= chunks.length) {
            activeUtteranceRef.current = null;
            setSpeechState(null);
            return;
          }

          const voices = synth.getVoices();
          const matchedLocalVoice = findLocalMatchingVoice(voices, locale);

          const utterance = new SpeechSynthesisUtterance(chunks[chunkIndex]);
          utterance.lang = locale;
          utterance.volume = 1;
          utterance.rate = 0.95;

          if (matchedLocalVoice) {
            utterance.voice = matchedLocalVoice;
          }

          utterance.onend = () => {
            if (requestIdRef.current !== currentRequestId) return;
            speakChunk(chunkIndex + 1);
          };
          utterance.onerror = (e) => {
            console.error('Speech error:', e);
            if (requestIdRef.current !== currentRequestId) return;
            activeUtteranceRef.current = null;
            setSpeechState(null);
          };

          activeUtteranceRef.current = utterance;
          synth.speak(utterance);
        };

        synth.cancel();
        setSpeechState({
          section,
          status: 'playing',
          reportData,
          language,
        });
        speechStartTimerRef.current = setTimeout(() => {
          speechStartTimerRef.current = null;
          if (requestIdRef.current !== currentRequestId) return;
          synth.resume();
          speakChunk(0);
        }, CHROMIUM_CANCEL_DELAY_MS);
      };

      const playAudioUrl = async (
        blobUrl: string,
        onPlaybackError: () => void
      ) => {
        if (requestIdRef.current !== currentRequestId) return;

        const audio = new Audio(blobUrl);
        audioRef.current = audio;

        audio.onended = () => {
          if (requestIdRef.current === currentRequestId) {
            stop();
          }
        };
        audio.onerror = () => {
          if (requestIdRef.current === currentRequestId) {
            onPlaybackError();
          }
        };

        setSpeechState({
          section,
          status: 'playing',
          reportData,
          language,
        });
        await audio.play();
      };

      // 1. Replay cached objectUrl immediately without calling /api/tts
      const cachedUrl = cacheRef.current.get(cacheKey);
      if (cachedUrl) {
        try {
          await playAudioUrl(cachedUrl, () => {
            URL.revokeObjectURL(cachedUrl);
            cacheRef.current.delete(cacheKey);
            playBrowserBackup();
          });
          return;
        } catch {
          URL.revokeObjectURL(cachedUrl);
          cacheRef.current.delete(cacheKey);
        }
      }

      setSpeechState({
        section,
        status: 'loading',
        reportData,
        language,
      });

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const timeoutId = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);

      try {
        const response = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, language }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (requestIdRef.current !== currentRequestId) {
          return;
        }

        if (!response.ok) {
          playBrowserBackup();
          return;
        }

        const blob = await response.blob();
        if (requestIdRef.current !== currentRequestId) {
          return;
        }

        if (blob.size === 0) {
          playBrowserBackup();
          return;
        }

        const blobUrl = URL.createObjectURL(blob);
        cacheRef.current.set(cacheKey, blobUrl);

        await playAudioUrl(blobUrl, () => {
          playBrowserBackup();
        });
      } catch {
        clearTimeout(timeoutId);
        if (requestIdRef.current === currentRequestId) {
          playBrowserBackup();
        }
      }
    },
    [
      activeSection,
      activeStatus,
      cacheRef,
      cleanupMedia,
      language,
      locale,
      reportData,
      stop,
    ]
  );

  return {
    activeSection,
    activeStatus,
    toggle,
    stop,
  };
}

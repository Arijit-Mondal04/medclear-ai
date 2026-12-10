import { GoogleGenAI } from '@google/genai';
import { NextResponse } from 'next/server';
import {
  handleGeminiRouteError,
  MAX_FILE_BYTES,
  validateRequestSize,
} from '@/lib/apiHelpers';
import {
  getLanguageOption,
  normalizeSupportedLanguage,
  type SupportedLanguage,
} from '@/lib/languages';

const DEFAULT_TTS_MODEL = 'gemini-2.5-flash-tts';
const FALLBACK_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const DEFAULT_SAMPLE_RATE = 24000;
const MAX_GEMINI_TTS_CHARS = 1200;
const MAX_MP3_FALLBACK_CHARS = 900;
const MAX_MP3_CHUNK_CHARS = 180;
const MAX_SERVER_CACHE_ENTRIES = 50;

const STANDARD_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface CachedAudio {
  buffer: Buffer;
  contentType: string;
}

const ttsServerCache = new Map<string, CachedAudio>();

function setServerCache(key: string, value: CachedAudio) {
  if (ttsServerCache.size >= MAX_SERVER_CACHE_ENTRIES) {
    const oldestKey = ttsServerCache.keys().next().value;
    if (oldestKey !== undefined) {
      ttsServerCache.delete(oldestKey);
    }
  }
  ttsServerCache.set(key, value);
}

function getErrorStatus(error: unknown): number | undefined {
  if (
    error &&
    typeof error === 'object' &&
    'status' in error &&
    typeof error.status === 'number'
  ) {
    return error.status;
  }
  return undefined;
}

function buildWavBuffer(
  pcmBuffer: Buffer,
  sampleRate = DEFAULT_SAMPLE_RATE,
  channels = 1,
  bitsPerSample = 16
): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM subchunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcmBuffer.length, 40);

  return Buffer.concat([header, pcmBuffer]);
}

function parseSampleRate(mimeType: string): number {
  const match = mimeType.match(/rate=(\d+)/i);
  if (!match) return DEFAULT_SAMPLE_RATE;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_SAMPLE_RATE;
}

function isRawPcmMimeType(mimeType: string): boolean {
  const lower = mimeType.toLowerCase();
  return lower.startsWith('audio/l16') || lower.startsWith('audio/pcm');
}

function splitTextForMp3Chunks(
  rawText: string,
  maxTotalChars = MAX_MP3_FALLBACK_CHARS,
  maxChunkChars = MAX_MP3_CHUNK_CHARS
): string[] {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  let capped = normalized;
  if (normalized.length > maxTotalChars) {
    const slice = normalized.slice(0, maxTotalChars);
    const lastSpace = slice.lastIndexOf(' ');
    capped = (lastSpace > maxTotalChars * 0.7 ? slice.slice(0, lastSpace) : slice).trim();
  }

  const words = capped.split(' ').filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > maxChunkChars) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChunkChars) {
        chunks.push(word.slice(i, i + maxChunkChars));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChunkChars) {
      if (current) chunks.push(current);
      current = word;
    } else {
      current = candidate;
    }

    const endsSentence =
      /[।?!]$/.test(word) || (/\.$/.test(word) && !/^\d+\.$/.test(word));
    if (endsSentence && current) {
      chunks.push(current);
      current = '';
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

function mapLangCode(language: SupportedLanguage): 'en' | 'hi' | 'bn' {
  if (language === 'hi') return 'hi';
  if (language === 'bn') return 'bn';
  return 'en';
}

async function synthesizeGoogleTranslateMp3(
  text: string,
  language: SupportedLanguage
): Promise<Buffer> {
  const langCode = mapLangCode(language);
  const chunks = splitTextForMp3Chunks(text);

  if (chunks.length === 0) {
    throw new Error('No speakable text provided for MP3 synthesis.');
  }

  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${langCode}&q=${encodeURIComponent(
      chunk
    )}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': STANDARD_USER_AGENT,
      },
    });
    if (!res.ok) {
      throw new Error(`Translate TTS chunk failed with status ${res.status}`);
    }
    const arrayBuffer = await res.arrayBuffer();
    buffers.push(Buffer.from(arrayBuffer));
  }

  return Buffer.concat(buffers);
}

async function synthesizeGeminiAudio(
  text: string,
  language: SupportedLanguage
): Promise<CachedAudio> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not set. Add it to .env.local and restart the server.'
    );
  }

  const langOption = getLanguageOption(language);
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });
  const explicitTtsModel = process.env.GEMINI_TTS_MODEL?.trim();
  const ttsModel = explicitTtsModel || DEFAULT_TTS_MODEL;
  const ttsPrompt = `Read the following medical report summary and doctor questions aloud in a calm, warm, reassuring tone in ${langOption.geminiLanguageName}. Read clearly and naturally without adding extra commentary:\n\n${text}`;
  const ttsConfig = {
    responseModalities: ['AUDIO'],
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: 'Aoede',
        },
      },
    },
  };

  let response;
  try {
    response = await ai.models.generateContent({
      model: ttsModel,
      contents: ttsPrompt,
      config: ttsConfig,
    });
  } catch (ttsError) {
    const status = getErrorStatus(ttsError);
    if (
      !explicitTtsModel &&
      status === 404 &&
      ttsModel !== FALLBACK_TTS_MODEL
    ) {
      response = await ai.models.generateContent({
        model: FALLBACK_TTS_MODEL,
        contents: ttsPrompt,
        config: ttsConfig,
      });
    } else {
      throw ttsError;
    }
  }

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const inlineAudio = parts.find((part) => part.inlineData?.data)?.inlineData;

  if (!inlineAudio?.data) {
    throw new Error('Gemini TTS did not return audio data.');
  }

  const rawAudioBuffer = Buffer.from(inlineAudio.data, 'base64');
  const mimeType = inlineAudio.mimeType || 'audio/L16;rate=24000';

  if (isRawPcmMimeType(mimeType)) {
    const sampleRate = parseSampleRate(mimeType);
    const wavBuffer = buildWavBuffer(rawAudioBuffer, sampleRate, 1, 16);
    return { buffer: wavBuffer, contentType: 'audio/wav' };
  }

  return { buffer: rawAudioBuffer, contentType: mimeType };
}

export async function POST(request: Request) {
  try {
    const sizeError = validateRequestSize(request, MAX_FILE_BYTES);
    if (sizeError) return sizeError;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid request payload.' },
        { status: 400 }
      );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { error: 'Invalid request payload.' },
        { status: 400 }
      );
    }

    const record = body as Record<string, unknown>;
    const rawText = typeof record.text === 'string' ? record.text.trim() : '';
    if (!rawText) {
      return NextResponse.json(
        { error: 'Text is required for audio synthesis.' },
        { status: 400 }
      );
    }

    const text = rawText.slice(0, MAX_GEMINI_TTS_CHARS);
    const language = normalizeSupportedLanguage(record.language);
    const cacheKey = `${language}:${text}`;

    // Return cached server-side audio buffer immediately if present
    const cached = ttsServerCache.get(cacheKey);
    if (cached) {
      return new NextResponse(new Uint8Array(cached.buffer), {
        status: 200,
        headers: {
          'Content-Type': cached.contentType,
          'Cache-Control': 'no-store',
        },
      });
    }

    let synthesized: CachedAudio;
    try {
      synthesized = await synthesizeGeminiAudio(text, language);
    } catch (geminiError) {
      const status = getErrorStatus(geminiError);
      console.warn(
        `Gemini TTS unavailable (${status ?? 'error'}), generating MP3 fallback.`
      );
      const mp3Buffer = await synthesizeGoogleTranslateMp3(text, language);
      synthesized = { buffer: mp3Buffer, contentType: 'audio/mpeg' };
    }

    setServerCache(cacheKey, synthesized);

    return new NextResponse(new Uint8Array(synthesized.buffer), {
      status: 200,
      headers: {
        'Content-Type': synthesized.contentType,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return handleGeminiRouteError(error);
  }
}

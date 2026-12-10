import { NextResponse } from 'next/server';
import type { ManualTestEntry } from '@/types/report';

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export function normalizeMimeType(mimeType: string, fileName: string): string {
  const normalized = mimeType.toLowerCase().trim();
  if (normalized === 'image/jpg') return 'image/jpeg';
  if (ALLOWED_MIME_TYPES.has(normalized)) return normalized;

  if (!normalized || normalized === 'application/octet-stream') {
    const lowerName = fileName.toLowerCase();
    if (lowerName.endsWith('.pdf')) return 'application/pdf';
    if (lowerName.endsWith('.png')) return 'image/png';
    if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
      return 'image/jpeg';
    }
    if (lowerName.endsWith('.webp')) return 'image/webp';
  }

  return normalized;
}

export async function validateAndReadUploadedFile(
  file: FormDataEntryValue | null,
  label = 'report'
): Promise<{ buffer: Buffer; mimeType: string } | { errorResponse: NextResponse }> {
  if (!(file instanceof File)) {
    return {
      errorResponse: NextResponse.json(
        { error: `Please select a PDF or image file for ${label}.` },
        { status: 400 }
      ),
    };
  }

  if (file.size === 0) {
    return {
      errorResponse: NextResponse.json(
        { error: `The uploaded file for ${label} is empty.` },
        { status: 400 }
      ),
    };
  }

  if (file.size > MAX_FILE_BYTES) {
    return {
      errorResponse: NextResponse.json(
        {
          error: `The file for ${label} exceeds the 10 MB limit. Please upload a smaller file.`,
        },
        { status: 400 }
      ),
    };
  }

  const mimeType = normalizeMimeType(file.type, file.name);
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return {
      errorResponse: NextResponse.json(
        {
          error: `Unsupported file type for ${label}. Please upload a PDF, PNG, JPG, or WEBP lab report.`,
        },
        { status: 400 }
      ),
    };
  }

  // Process transiently in memory; never write to disk or store on the server.
  const arrayBuffer = await file.arrayBuffer();
  return { buffer: Buffer.from(arrayBuffer), mimeType };
}

export function isValidManualEntry(entry: unknown): entry is ManualTestEntry {
  if (!entry || typeof entry !== 'object') return false;
  const candidate = entry as Record<string, unknown>;
  return (
    typeof candidate.name === 'string' &&
    candidate.name.trim().length > 0 &&
    typeof candidate.value === 'string' &&
    candidate.value.trim().length > 0
  );
}

export function sanitizeManualEntries(rawTests: unknown): ManualTestEntry[] {
  if (!Array.isArray(rawTests)) return [];
  return rawTests
    .filter(isValidManualEntry)
    .map((item, idx) => ({
      id: typeof item.id === 'string' && item.id ? item.id : `manual-${idx}`,
      name: item.name.trim(),
      value: item.value.trim(),
      unit: typeof item.unit === 'string' ? item.unit.trim() : '',
      referenceRange:
        typeof item.referenceRange === 'string' ? item.referenceRange.trim() : '',
    }));
}

export function validateRequestSize(
  request: Request,
  maxBytes = MAX_FILE_BYTES
): NextResponse | null {
  const rawLength = request.headers.get('content-length');
  if (!rawLength) return null;

  const contentLength = Number(rawLength);
  if (!Number.isFinite(contentLength) || contentLength < 0) {
    return NextResponse.json(
      { error: 'Invalid Content-Length header.' },
      { status: 400 }
    );
  }

  if (contentLength > maxBytes) {
    return NextResponse.json(
      { error: 'Request payload exceeds the 10 MB size limit.' },
      { status: 400 }
    );
  }

  return null;
}

export function handleGeminiRouteError(error: unknown): NextResponse {
  console.error('Gemini API route error:', error);

  const rawMessage =
    error instanceof Error && error.message
      ? error.message
      : typeof error === 'string' && error.trim()
        ? error
        : 'Analysis failed';

  const firstLine = rawMessage.split('\n')[0]?.trim() || 'Analysis failed';
  const safeMessage =
    firstLine.length > 300 ? `${firstLine.slice(0, 297)}...` : firstLine;

  return NextResponse.json({ error: safeMessage }, { status: 500 });
}

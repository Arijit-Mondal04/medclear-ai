import { NextResponse } from 'next/server';
import {
  handleGeminiRouteError,
  MAX_FILE_BYTES,
  sanitizeManualEntries,
  validateAndReadUploadedFile,
  validateRequestSize,
} from '@/lib/apiHelpers';
import {
  analyzeManualTests,
  analyzeUploadedReport,
  translateAnalysisResult,
} from '@/lib/gemini';
import { normalizeSupportedLanguage } from '@/lib/languages';
import type { AnalysisResponse } from '@/types/report';

const SUPPORTED_REPORT_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isValidExistingAnalysis(value: unknown): value is AnalysisResponse {
  if (!isPlainObject(value)) return false;
  return (
    Array.isArray(value.tests) &&
    typeof value.overallSummary === 'string' &&
    value.overallSummary.trim().length > 0 &&
    Array.isArray(value.doctorQuestions)
  );
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const sizeError = validateRequestSize(request, MAX_FILE_BYTES + 64 * 1024);
      if (sizeError) return sizeError;
      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        return NextResponse.json(
          { error: 'Invalid request payload.' },
          { status: 400 }
        );
      }

      const language = normalizeSupportedLanguage(formData.get('language'));
      const validated = await validateAndReadUploadedFile(
        formData.get('file'),
        'your lab report'
      );

      if ('errorResponse' in validated) {
        return validated.errorResponse;
      }

      if (!SUPPORTED_REPORT_MIME_TYPES.has(validated.mimeType)) {
        return NextResponse.json(
          {
            error:
              'Unsupported file type. Allowed formats: PNG, JPEG, WEBP, or PDF.',
          },
          { status: 400 }
        );
      }

      const result = await analyzeUploadedReport(
        validated.buffer,
        validated.mimeType,
        language
      );
      return NextResponse.json(result, {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    if (contentType.includes('application/json')) {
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

      if (!isPlainObject(body)) {
        return NextResponse.json(
          { error: 'Invalid request payload.' },
          { status: 400 }
        );
      }

      const language = normalizeSupportedLanguage(body.language);

      if (body.existingAnalysis !== undefined) {
        if (!isValidExistingAnalysis(body.existingAnalysis)) {
          return NextResponse.json(
            { error: 'Invalid existing analysis payload.' },
            { status: 400 }
          );
        }

        const translated = await translateAnalysisResult(
          body.existingAnalysis,
          language
        );
        return NextResponse.json(translated, {
          status: 200,
          headers: { 'Cache-Control': 'no-store' },
        });
      }

      const validEntries = sanitizeManualEntries(body.tests);
      if (validEntries.length === 0) {
        return NextResponse.json(
          { error: 'Please enter at least one test with a Test Name and Result.' },
          { status: 400 }
        );
      }

      const result = await analyzeManualTests(validEntries, language);
      return NextResponse.json(result, {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    return NextResponse.json(
      {
        error:
          'Invalid or empty request payload. Expected multipart/form-data or application/json.',
      },
      { status: 400 }
    );
  } catch (error) {
    return handleGeminiRouteError(error);
  }
}

import { NextResponse } from 'next/server';
import {
  handleGeminiRouteError,
  sanitizeManualEntries,
  validateAndReadUploadedFile,
} from '@/lib/apiHelpers';
import {
  analyzeManualTests,
  analyzeUploadedReport,
  translateAnalysisResult,
} from '@/lib/gemini';
import { normalizeSupportedLanguage } from '@/lib/languages';
import type { AnalysisResponse } from '@/types/report';

function isValidExistingAnalysis(value: unknown): value is AnalysisResponse {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    Array.isArray(candidate.tests) &&
    typeof candidate.overallSummary === 'string' &&
    Array.isArray(candidate.doctorQuestions)
  );
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const language = normalizeSupportedLanguage(formData.get('language'));
      const validated = await validateAndReadUploadedFile(
        formData.get('file'),
        'your lab report'
      );

      if ('errorResponse' in validated) {
        return validated.errorResponse;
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
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return NextResponse.json(
          { error: 'Invalid JSON request body.' },
          { status: 400 }
        );
      }

      const record =
        body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
      const language = normalizeSupportedLanguage(record.language);

      if (isValidExistingAnalysis(record.existingAnalysis)) {
        const translated = await translateAnalysisResult(
          record.existingAnalysis,
          language
        );
        return NextResponse.json(translated, {
          status: 200,
          headers: { 'Cache-Control': 'no-store' },
        });
      }

      const validEntries = sanitizeManualEntries(record.tests);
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
      { error: 'Unsupported Content-Type. Expected multipart/form-data or application/json.' },
      { status: 415 }
    );
  } catch (error) {
    return handleGeminiRouteError(error);
  }
}

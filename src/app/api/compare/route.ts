import { NextResponse } from 'next/server';
import {
  handleGeminiRouteError,
  MAX_FILE_BYTES,
  sanitizeManualEntries,
  validateAndReadUploadedFile,
  validateRequestSize,
} from '@/lib/apiHelpers';
import { compareTestLists } from '@/lib/compare';
import {
  extractReportTests,
  generateComparisonQuestions,
} from '@/lib/gemini';
import { normalizeSupportedLanguage } from '@/lib/languages';
import type { ComparisonResponse, ExtractedTestItem } from '@/types/report';

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

async function resolveReportTests(
  formData: FormData,
  prefix: 'earlier' | 'newer',
  label: string
): Promise<{ tests: ExtractedTestItem[] } | { errorResponse: NextResponse }> {
  const rawMode = formData.get(`${prefix}Mode`);
  const mode = rawMode === null ? 'manual' : String(rawMode);

  if (mode !== 'upload' && mode !== 'manual') {
    return {
      errorResponse: NextResponse.json(
        { error: `Invalid input mode specified for ${label}.` },
        { status: 400 }
      ),
    };
  }

  if (mode === 'upload') {
    const validated = await validateAndReadUploadedFile(
      formData.get(`${prefix}File`),
      label
    );
    if ('errorResponse' in validated) {
      return { errorResponse: validated.errorResponse };
    }
    const extracted = await extractReportTests(
      validated.buffer,
      validated.mimeType
    );
    if (extracted.length === 0) {
      return {
        errorResponse: NextResponse.json(
          {
            error: `No readable lab test rows were found in ${label}. Please check that the file is clear or switch to Manual Entry.`,
          },
          { status: 400 }
        ),
      };
    }
    return { tests: extracted };
  }

  const rawJson = formData.get(`${prefix}Tests`);
  let parsed: unknown = [];
  if (typeof rawJson === 'string' && rawJson.trim()) {
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return {
        errorResponse: NextResponse.json(
          { error: `Invalid test list provided for ${label}.` },
          { status: 400 }
        ),
      };
    }
  }

  const sanitized = sanitizeManualEntries(parsed);
  if (sanitized.length === 0) {
    return {
      errorResponse: NextResponse.json(
        {
          error: `Please enter at least one test with a Test Name and Result for ${label}.`,
        },
        { status: 400 }
      ),
    };
  }

  return {
    tests: sanitized.map((row) => ({
      name: row.name,
      value: row.value,
      unit: row.unit || 'Not specified',
      referenceRange: row.referenceRange || 'Not specified',
    })),
  };
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json(
        { error: 'Invalid or empty request payload. Expected multipart/form-data.' },
        { status: 400 }
      );
    }

    const sizeError = validateRequestSize(request, MAX_FILE_BYTES * 2 + 128 * 1024);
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

    const earlierDate = String(formData.get('earlierDate') ?? '').trim();
    const newerDate = String(formData.get('newerDate') ?? '').trim();
    const language = normalizeSupportedLanguage(formData.get('language'));

    if (!earlierDate || !newerDate) {
      return NextResponse.json(
        { error: 'Please select dates for both the Earlier and Newer reports.' },
        { status: 400 }
      );
    }

    if (!isValidIsoDate(earlierDate) || !isValidIsoDate(newerDate)) {
      return NextResponse.json(
        { error: 'Invalid date format. Expected YYYY-MM-DD for both reports.' },
        { status: 400 }
      );
    }

    if (earlierDate > newerDate) {
      return NextResponse.json(
        {
          error:
            'Report 1 (Earlier Date) must be on or before Report 2 (Newer Date).',
        },
        { status: 400 }
      );
    }

    const [earlierResolved, newerResolved] = await Promise.all([
      resolveReportTests(formData, 'earlier', 'Report 1 (Earlier Date)'),
      resolveReportTests(formData, 'newer', 'Report 2 (Newer Date)'),
    ]);

    if ('errorResponse' in earlierResolved) {
      return earlierResolved.errorResponse;
    }
    if ('errorResponse' in newerResolved) {
      return newerResolved.errorResponse;
    }

    const { matchedTests, unmatchedEarlier, unmatchedNewer } = compareTestLists(
      earlierResolved.tests,
      newerResolved.tests,
      earlierDate,
      newerDate
    );

    const doctorQuestions = await generateComparisonQuestions(
      matchedTests,
      unmatchedEarlier,
      unmatchedNewer,
      earlierDate,
      newerDate,
      language
    );

    const responsePayload: ComparisonResponse = {
      earlierDate,
      newerDate,
      matchedTests,
      unmatchedEarlier,
      unmatchedNewer,
      doctorQuestions,
    };

    return NextResponse.json(responsePayload, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return handleGeminiRouteError(error);
  }
}

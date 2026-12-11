import { describe, expect, it } from 'vitest';
import { POST as analyzePost } from '@/app/api/analyze/route';
import { POST as comparePost } from '@/app/api/compare/route';
import { POST as ttsPost } from '@/app/api/tts/route';
import {
  SAMPLE_CBC_TESTS,
  SAMPLE_COMPARISON_REPORTS,
  SAMPLE_REPORT_HEADER,
} from '@/data/sampleReport';
import {
  ALLOWED_MIME_TYPES,
  handleGeminiRouteError,
  MAX_FILE_BYTES,
  normalizeMimeType,
  sanitizeManualEntries,
  validateAndReadUploadedFile,
} from '@/lib/apiHelpers';
import { compareTestLists } from '@/lib/compare';
import {
  compressImageForUpload,
  computeScaledDimensions,
  MAX_NON_IMAGE_UPLOAD_BYTES,
  parseApiResponseSafe,
  PDF_UPLOAD_LIMIT_ERROR,
  validateUploadPayloadSize,
} from '@/lib/imageCompression';
import {
  getLanguageOption,
  normalizeSupportedLanguage,
  SUPPORTED_LANGUAGES,
} from '@/lib/languages';

describe('Biomarker Comparison Logic (compare.ts)', () => {
  it('matches tests only when case-insensitive name and unit both match', () => {
    const result = compareTestLists(
      [
        {
          name: 'Hemoglobin (Hgb)',
          value: '11.4',
          unit: 'g/dL',
          referenceRange: '12.0 - 16.0',
        },
        {
          name: 'Glucose',
          value: '98',
          unit: 'mg/dL',
          referenceRange: '70 - 99',
        },
        {
          name: 'Ferritin',
          value: '28',
          unit: 'ng/mL',
          referenceRange: '15 - 150',
        },
      ],
      [
        {
          name: '  hemoglobin (hgb) ',
          value: '12.6',
          unit: 'g/dL',
          referenceRange: '12.0 - 16.0',
        },
        {
          name: 'Glucose',
          value: '5.4',
          unit: 'mmol/L',
          referenceRange: '3.9 - 5.5',
        },
      ],
      '2026-06-15',
      '2026-12-01'
    );

    expect(result.matchedTests).toHaveLength(1);
    expect(result.matchedTests[0]).toMatchObject({
      name: 'hemoglobin (hgb)',
      earlierValue: '11.4',
      newerValue: '12.6',
      unit: 'g/dL',
      changeLabel: '+1.2',
      direction: 'up',
    });

    // Glucose with mismatched units and Ferritin must remain unmatched
    expect(result.unmatchedEarlier.map((t) => t.name)).toEqual([
      'Glucose',
      'Ferritin',
    ]);
    expect(result.unmatchedNewer.map((t) => t.name)).toEqual(['Glucose']);
  });

  it('computes down, flat, and non-numeric comparison directions accurately', () => {
    const result = compareTestLists(
      [
        { name: 'WBC', value: '7.4', unit: 'x10^3/uL', referenceRange: '4.0 - 11.0' },
        { name: 'MCV', value: '84.0', unit: 'fL', referenceRange: '80.0 - 100.0' },
        { name: 'Urine Protein', value: 'Negative', unit: '-', referenceRange: 'Negative' },
      ],
      [
        { name: 'WBC', value: '6.8', unit: 'x10^3/uL', referenceRange: '4.0 - 11.0' },
        { name: 'MCV', value: '84.0', unit: 'fL', referenceRange: '80.0 - 100.0' },
        { name: 'Urine Protein', value: 'Trace', unit: 'n/a', referenceRange: 'Negative' },
      ],
      '2026-01-01',
      '2026-06-01'
    );

    expect(result.matchedTests).toHaveLength(3);
    expect(result.matchedTests[0]).toMatchObject({
      changeLabel: '-0.6',
      direction: 'down',
    });
    expect(result.matchedTests[1]).toMatchObject({
      changeLabel: 'No change',
      direction: 'flat',
    });
    expect(result.matchedTests[2]).toMatchObject({
      changeLabel: 'Non-numeric',
      direction: 'non_numeric',
    });
  });
});

describe('Language Configuration & Fallback Helpers (languages.ts)', () => {
  it('exposes English, Hindi, and Bengali with valid speech locales', () => {
    expect(SUPPORTED_LANGUAGES.map((l) => l.code)).toEqual(['en', 'hi', 'bn']);
    expect(getLanguageOption('en').locale).toBe('en-US');
    expect(getLanguageOption('hi').locale).toBe('hi-IN');
    expect(getLanguageOption('bn').locale).toBe('bn-IN');
  });

  it('normalizes language aliases and safely falls back to English', () => {
    expect(normalizeSupportedLanguage('hi')).toBe('hi');
    expect(normalizeSupportedLanguage('Hindi')).toBe('hi');
    expect(normalizeSupportedLanguage('hi-IN')).toBe('hi');
    expect(normalizeSupportedLanguage('bn')).toBe('bn');
    expect(normalizeSupportedLanguage('Bangla')).toBe('bn');
    expect(normalizeSupportedLanguage('bengali')).toBe('bn');
    expect(normalizeSupportedLanguage('fr')).toBe('en');
    expect(normalizeSupportedLanguage('')).toBe('en');
    expect(normalizeSupportedLanguage(null)).toBe('en');
    expect(normalizeSupportedLanguage(42)).toBe('en');
  });
});

describe('Synthetic Sample Report Structure (sampleReport.ts)', () => {
  it('labels sample metadata explicitly as synthetic demo data', () => {
    expect(SAMPLE_REPORT_HEADER.patientName).toBe(
      'Sample Patient (Synthetic Demo)'
    );
    expect(SAMPLE_REPORT_HEADER.reportTitle).toBe(
      'Sample CBC Report (Synthetic Demo Data)'
    );
  });

  it('provides complete CBC sample entries and comparison fixtures', () => {
    expect(SAMPLE_CBC_TESTS).toHaveLength(6);
    for (const row of SAMPLE_CBC_TESTS) {
      expect(row.id.trim().length).toBeGreaterThan(0);
      expect(row.name.trim().length).toBeGreaterThan(0);
      expect(row.value.trim().length).toBeGreaterThan(0);
      expect(row.unit.trim().length).toBeGreaterThan(0);
      expect(row.referenceRange.trim().length).toBeGreaterThan(0);
    }

    expect(
      SAMPLE_COMPARISON_REPORTS.earlierDate <
        SAMPLE_COMPARISON_REPORTS.newerDate
    ).toBe(true);

    const compared = compareTestLists(
      SAMPLE_COMPARISON_REPORTS.earlierTests,
      SAMPLE_COMPARISON_REPORTS.newerTests,
      SAMPLE_COMPARISON_REPORTS.earlierDate,
      SAMPLE_COMPARISON_REPORTS.newerDate
    );
    expect(compared.matchedTests).toHaveLength(6);
    expect(compared.unmatchedEarlier.map((t) => t.name)).toEqual(['Ferritin']);
    expect(compared.unmatchedNewer.map((t) => t.name)).toEqual(['Vitamin B12']);
  });
});

describe('API Input & MIME Validation Helpers (apiHelpers.ts)', () => {
  it('enforces the exact allowed MIME type set', () => {
    expect(Array.from(ALLOWED_MIME_TYPES).sort()).toEqual([
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
    ]);
    expect(normalizeMimeType('image/jpg', 'lab.jpg')).toBe('image/jpeg');
    expect(normalizeMimeType('', 'scan.pdf')).toBe('application/pdf');
    // Disallowed explicit MIME must not be overridden by a .png filename
    expect(normalizeMimeType('text/html', 'report.png')).toBe('text/html');
  });

  it('rejects missing, empty, oversized, and unsupported files with HTTP 400', async () => {
    const missing = await validateAndReadUploadedFile(null, 'test report');
    expect('errorResponse' in missing).toBe(true);
    if ('errorResponse' in missing) {
      expect(missing.errorResponse.status).toBe(400);
    }

    const emptyFile = new File([], 'empty.png', { type: 'image/png' });
    const emptyRes = await validateAndReadUploadedFile(emptyFile, 'test report');
    expect('errorResponse' in emptyRes).toBe(true);
    if ('errorResponse' in emptyRes) {
      expect(emptyRes.errorResponse.status).toBe(400);
    }

    const oversizedFile = new File(
      [new Uint8Array(MAX_FILE_BYTES + 1)],
      'huge.pdf',
      { type: 'application/pdf' }
    );
    const oversizedRes = await validateAndReadUploadedFile(
      oversizedFile,
      'test report'
    );
    expect('errorResponse' in oversizedRes).toBe(true);
    if ('errorResponse' in oversizedRes) {
      expect(oversizedRes.errorResponse.status).toBe(400);
    }

    const badMimeFile = new File(['hello'], 'payload.png', {
      type: 'text/plain',
    });
    const badMimeRes = await validateAndReadUploadedFile(
      badMimeFile,
      'test report'
    );
    expect('errorResponse' in badMimeRes).toBe(true);
    if ('errorResponse' in badMimeRes) {
      expect(badMimeRes.errorResponse.status).toBe(400);
    }

    const validFile = new File([new Uint8Array([1, 2, 3, 4])], 'cbc.png', {
      type: 'image/png',
    });
    const validRes = await validateAndReadUploadedFile(validFile, 'test report');
    expect('buffer' in validRes).toBe(true);
    if ('buffer' in validRes) {
      expect(validRes.mimeType).toBe('image/png');
      expect(validRes.buffer.length).toBe(4);
    }
  });

  it('sanitizes manual entries and strips stack traces in error responses', async () => {
    const sanitized = sanitizeManualEntries([
      { id: '1', name: '  Hemoglobin  ', value: ' 12.1 ', unit: ' g/dL ', referenceRange: '' },
      { id: '2', name: '   ', value: '10', unit: 'mg/dL', referenceRange: '' },
      null,
    ]);
    expect(sanitized).toEqual([
      {
        id: '1',
        name: 'Hemoglobin',
        value: '12.1',
        unit: 'g/dL',
        referenceRange: '',
      },
    ]);

    const err = new Error('Model unavailable\n    at internalPath (/app/secret.ts:12:4)');
    const res = handleGeminiRouteError(err);
    expect(res.status).toBe(500);
    const json = (await res.json()) as { error: string };
    expect(json.error).toBe('Model unavailable');
    expect(json.error).not.toContain('at internalPath');
  });

  it('returns HTTP 400 JSON errors for invalid or oversized route payloads', async () => {
    const emptyAnalyzeReq = new Request('http://localhost/api/analyze', {
      method: 'POST',
    });
    const emptyAnalyzeRes = await analyzePost(emptyAnalyzeReq);
    expect(emptyAnalyzeRes.status).toBe(400);

    const badJsonAnalyzeReq = new Request('http://localhost/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tests: [] }),
    });
    const badJsonAnalyzeRes = await analyzePost(badJsonAnalyzeReq);
    expect(badJsonAnalyzeRes.status).toBe(400);

    const oversizedTtsReq = new Request('http://localhost/api/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': String(MAX_FILE_BYTES + 100),
      },
      body: JSON.stringify({ text: 'Hello' }),
    });
    const oversizedTtsRes = await ttsPost(oversizedTtsReq);
    expect(oversizedTtsRes.status).toBe(400);

    const emptyTtsReq = new Request('http://localhost/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '   ' }),
    });
    const emptyTtsRes = await ttsPost(emptyTtsReq);
    expect(emptyTtsRes.status).toBe(400);

    const badCompareReq = new Request('http://localhost/api/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const badCompareRes = await comparePost(badCompareReq);
    expect(badCompareRes.status).toBe(400);
  });
});

describe('Upload Compression & Payload Guards (imageCompression.ts)', () => {
  it('scales image dimensions proportionally so the longest edge is at most 1800px', () => {
    expect(computeScaledDimensions(4000, 3000)).toEqual({
      width: 1800,
      height: 1350,
    });
    expect(computeScaledDimensions(1500, 3000)).toEqual({
      width: 900,
      height: 1800,
    });
    expect(computeScaledDimensions(1200, 900)).toEqual({
      width: 1200,
      height: 900,
    });
  });

  it('rejects PDFs exceeding 3.2 MB with a clear limit message and leaves PDFs untouched', async () => {
    const oversizedPdf = new File(
      [new Uint8Array(MAX_NON_IMAGE_UPLOAD_BYTES + 1)],
      'big-report.pdf',
      { type: 'application/pdf' }
    );
    expect(validateUploadPayloadSize(oversizedPdf)).toEqual({
      valid: false,
      error: PDF_UPLOAD_LIMIT_ERROR,
    });

    const validPdf = new File([new Uint8Array(1024)], 'small-report.pdf', {
      type: 'application/pdf',
    });
    expect(validateUploadPayloadSize(validPdf)).toEqual({ valid: true });
    expect(await compressImageForUpload(validPdf)).toBe(validPdf);
  });

  it('safely parses HTTP 413 and non-JSON gateway errors without throwing', async () => {
    const res413 = new Response('Request Entity Too Large', { status: 413 });
    const parsed413 = await parseApiResponseSafe(res413, 'Fallback');
    expect(parsed413.ok).toBe(false);
    if (!parsed413.ok) {
      expect(parsed413.error).toContain('4.5 MB');
    }

    const resHtml502 = new Response('<html><body>Bad Gateway</body></html>', {
      status: 502,
      headers: { 'Content-Type': 'text/html' },
    });
    const parsed502 = await parseApiResponseSafe(resHtml502, 'Fallback error');
    expect(parsed502).toEqual({ ok: false, error: 'Fallback error' });

    const resJsonErr = new Response(JSON.stringify({ error: 'Invalid input' }), {
      status: 400,
    });
    expect(await parseApiResponseSafe(resJsonErr, 'Fallback')).toEqual({
      ok: false,
      error: 'Invalid input',
    });

    const resJsonOk = new Response(JSON.stringify({ tests: [] }), {
      status: 200,
    });
    expect(await parseApiResponseSafe(resJsonOk, 'Fallback')).toEqual({
      ok: true,
      data: { tests: [] },
    });
  });
});

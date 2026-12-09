import { GoogleGenAI, Type, type Schema } from '@google/genai';
import {
  getLanguageOption,
  type SupportedLanguage,
} from '@/lib/languages';
import type {
  AnalysisResponse,
  AnalyzedTest,
  ComparedTestRow,
  ExtractedTestItem,
  ManualTestEntry,
  TestStatus,
  UnmatchedTest,
} from '@/types/report';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_FAST_MODEL = 'gemini-3.1-flash-lite';

export const SAFETY_SYSTEM_INSTRUCTION = `You are a patient-friendly medical lab report explainer. Your sole role is to help patients understand the terminology, measurements, and reference ranges printed on their laboratory reports in clear, empathetic, plain language (around a 6th to 8th grade reading level).

STRICT SAFETY RULES — YOU MUST OBEY ALL OF THESE WITHOUT EXCEPTION IN EVERY LANGUAGE:
1. NEVER diagnose or suggest that the user has or does not have any disease, disorder, or medical condition.
2. NEVER prescribe, recommend, start, stop, or adjust any medication, over-the-counter drug, vitamin, or supplement.
3. NEVER recommend any medical treatment, therapy, procedure, diet, or clinical management plan.
4. NEVER tell the user to ignore, dismiss, or disregard any lab result, whether it appears in range, slightly out of range, significantly out of range, or unknown.
5. NEVER claim that results are "nothing to worry about" or replace a clinician's judgment. Always encourage reviewing the full report with a qualified healthcare professional who knows their health history.

MULTILINGUAL & ACCURACY REQUIREMENTS:
- Write overallSummary, plainLanguageExplanation, importantPoints, and doctorQuestions in the exact target language requested by the user prompt, using natural, respectful, patient-friendly wording.
- Keep medical test names (name), measured values (value), units (unit), and reference ranges (referenceRange) accurate and faithful to the original report. Do NOT alter numbers, units, or reference range bounds.
- STRICT REFERENCE RANGE RULE: If a reference range is omitted on an uploaded report or left blank / "Range not supplied by report" in manual entry, NEVER guess, infer, or supply standard medical reference ranges from memory. You MUST set referenceRange to "Range not supplied by report", set status to "unknown", and explain what the test generally measures without claiming whether the number is high, low, or normal.
- For each test, populate:
  - name: The accurate lab test name.
  - value: The measured value as a string (keep exact number/text).
  - unit: The measurement unit (or "Not specified" if absent).
  - referenceRange: The lab's reference range (or "Range not supplied by report" if absent).
  - status: Set to "in_range" if the value falls within the provided reference range, "out_of_range" if it falls outside the provided reference range, or "unknown" if the reference range is missing ("Range not supplied by report") or non-numeric comparison is not possible.
  - plainLanguageExplanation: 2-3 calm, jargon-free sentences in the target language explaining what this marker generally measures in the body and how the reported number compares to the stated reference range (e.g., within, slightly below, above), without diagnosing or recommending treatment.
- overallSummary: A concise 2-4 sentence neutral summary in the target language covering what panel/tests were reviewed, how many values are within or outside the stated reference ranges, and a reminder to review the results with their healthcare provider.
- importantPoints: 3 to 5 neutral, practical key points in the target language to keep in mind about the readings (for example: what lab reference ranges represent, that lab methods and personal baselines vary, which readings are outside the stated reference range and worth discussing, and why trends over time matter)—strictly without diagnosing or giving treatment advice.
- doctorQuestions: 3 to 5 thoughtful, specific questions in the target language that the patient can bring to their doctor based on these test results.`;

const ANALYSIS_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    tests: {
      type: Type.ARRAY,
      description: 'Extracted and explained laboratory test results.',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Accurate name of the lab test.' },
          value: { type: Type.STRING, description: 'Exact measured test value.' },
          unit: { type: Type.STRING, description: 'Accurate unit of measurement, or "Not specified".' },
          referenceRange: {
            type: Type.STRING,
            description: 'Accurate lab reference range, or "Not specified".',
          },
          status: {
            type: Type.STRING,
            enum: ['in_range', 'out_of_range', 'unknown'],
            description:
              'Comparison against referenceRange: in_range, out_of_range, or unknown.',
          },
          plainLanguageExplanation: {
            type: Type.STRING,
            description:
              'Patient-friendly explanation in the target language without diagnoses, prescriptions, or treatment advice.',
          },
        },
        required: [
          'name',
          'value',
          'unit',
          'referenceRange',
          'status',
          'plainLanguageExplanation',
        ],
      },
    },
    overallSummary: {
      type: Type.STRING,
      description: 'Neutral, patient-friendly high-level summary in the target language.',
    },
    importantPoints: {
      type: Type.ARRAY,
      description:
        '3 to 5 neutral key points to keep in mind about the readings in the target language.',
      items: { type: Type.STRING },
    },
    doctorQuestions: {
      type: Type.ARRAY,
      description:
        'Helpful questions for the patient to ask their healthcare provider in the target language.',
      items: { type: Type.STRING },
    },
  },
  required: ['tests', 'overallSummary', 'importantPoints', 'doctorQuestions'],
};

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not set. Add it to .env.local and restart the server.'
    );
  }
  return new GoogleGenAI({ apiKey });
}

function getModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
}

function stripMarkdownJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*\r?\n?/i, '')
    .replace(/\r?\n?```\s*$/i, '')
    .trim();
}

function parseModelJson(rawText: string | undefined): unknown {
  const trimmed = rawText?.trim();
  if (!trimmed) {
    throw new Error('Gemini returned an empty response.');
  }

  const cleaned = stripMarkdownJsonFences(trimmed);
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    const parseReason = err instanceof Error ? err.message : 'Invalid JSON';
    throw new Error(`Gemini returned invalid JSON (${parseReason}).`);
  }
}

async function generateWithTransientRetry(
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  const ai = getClient();
  const explicitModel = Boolean(process.env.GEMINI_MODEL?.trim());

  try {
    return await ai.models.generateContent(params);
  } catch (error) {
    const status =
      error &&
      typeof error === 'object' &&
      'status' in error &&
      typeof error.status === 'number'
        ? error.status
        : undefined;

    if (status === 503 || status === 500 || status === 429) {
      if (!explicitModel && params.model !== FALLBACK_FAST_MODEL) {
        console.warn(
          `Model ${params.model} returned ${status}; falling back to ${FALLBACK_FAST_MODEL}.`
        );
        return await ai.models.generateContent({
          ...params,
          model: FALLBACK_FAST_MODEL,
        });
      }
      await new Promise((resolve) => setTimeout(resolve, 800));
      return await ai.models.generateContent(params);
    }

    throw error;
  }
}

function normalizeStatus(status: unknown): TestStatus {
  if (status === 'in_range' || status === 'out_of_range' || status === 'unknown') {
    return status;
  }
  return 'unknown';
}

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

const MISSING_RANGE_LABEL = 'Range not supplied by report';

function normalizeReferenceRange(rawRange: unknown): string {
  const trimmed = String(rawRange ?? '').trim();
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    lower === 'not specified' ||
    lower === 'n/a' ||
    lower === 'none' ||
    lower === 'unknown' ||
    lower === '-' ||
    lower === 'range not supplied by report'
  ) {
    return MISSING_RANGE_LABEL;
  }
  return trimmed;
}

function normalizeAnalysisResponse(raw: unknown): AnalysisResponse {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Gemini returned an unexpected JSON structure.');
  }

  const record = raw as Record<string, unknown>;
  const rawTests = Array.isArray(record.tests) ? record.tests : [];

  const tests: AnalyzedTest[] = rawTests
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const referenceRange = normalizeReferenceRange(item.referenceRange);
      const status: TestStatus =
        referenceRange === MISSING_RANGE_LABEL
          ? 'unknown'
          : normalizeStatus(item.status);

      return {
        name: String(item.name ?? 'Unnamed Test').trim() || 'Unnamed Test',
        value: String(item.value ?? '').trim() || 'Not specified',
        unit: String(item.unit ?? '').trim() || 'Not specified',
        referenceRange,
        status,
        plainLanguageExplanation:
          String(item.plainLanguageExplanation ?? '').trim() ||
          'Please review this measurement with your healthcare provider for context specific to you.',
      };
    });

  const overallSummary =
    typeof record.overallSummary === 'string' && record.overallSummary.trim()
      ? record.overallSummary.trim()
      : 'Your lab values have been organized below. Please review this report with your healthcare provider.';

  const importantPoints = normalizeStringList(record.importantPoints).slice(0, 5);
  const doctorQuestions = normalizeStringList(record.doctorQuestions);

  return {
    tests,
    overallSummary,
    importantPoints:
      importantPoints.length > 0
        ? importantPoints
        : [
            'Reference ranges reflect typical values across a broad population and can vary slightly between laboratories.',
            'Your healthcare provider interprets each reading alongside your medical history, symptoms, and prior results.',
            'Even minor variations outside a reference range are worth reviewing directly with your clinician.',
          ],
    doctorQuestions:
      doctorQuestions.length > 0
        ? doctorQuestions
        : [
            'How do these lab results fit with my symptoms and health history?',
            'Are any follow-up tests or repeat measurements recommended?',
          ],
  };
}

async function generateStructuredAnalysis(
  contents: Parameters<GoogleGenAI['models']['generateContent']>[0]['contents']
): Promise<AnalysisResponse> {
  const response = await generateWithTransientRetry({
    model: getModelName(),
    contents,
    config: {
      systemInstruction: SAFETY_SYSTEM_INSTRUCTION,
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: ANALYSIS_RESPONSE_SCHEMA,
    },
  });

  const parsed = parseModelJson(response.text);
  return normalizeAnalysisResponse(parsed);
}

export async function analyzeUploadedReport(
  buffer: Buffer,
  mimeType: string,
  language: SupportedLanguage = 'en'
): Promise<AnalysisResponse> {
  const base64Data = buffer.toString('base64');
  const langOption = getLanguageOption(language);

  return generateStructuredAnalysis([
    {
      inlineData: {
        data: base64Data,
        mimeType,
      },
    },
    `Extract all laboratory test results from this medical report document. Keep all test names, measured values, units, and reference ranges accurate. Write overallSummary, each test's plainLanguageExplanation, importantPoints (3 to 5 neutral key points), and doctorQuestions in ${langOption.geminiLanguageName}, following all safety rules strictly. If the document does not contain readable lab test results, return an empty tests array and explain clearly in overallSummary in ${langOption.geminiLanguageName}.`,
  ]);
}

export async function analyzeManualTests(
  entries: ManualTestEntry[],
  language: SupportedLanguage = 'en'
): Promise<AnalysisResponse> {
  const langOption = getLanguageOption(language);
  const formattedRows = entries.map((entry, idx) => ({
    index: idx + 1,
    testName: entry.name.trim(),
    result: entry.value.trim(),
    unit: entry.unit.trim() || 'Not specified',
    referenceRange: entry.referenceRange.trim() || MISSING_RANGE_LABEL,
  }));

  const analysis = await generateStructuredAnalysis(
    `Analyze and explain these manually entered laboratory test results in ${langOption.geminiLanguageName}, following all safety rules strictly. Keep medical test names, numbers, units, and reference ranges accurate. If referenceRange is "${MISSING_RANGE_LABEL}", do NOT guess or supply a standard range—keep referenceRange as "${MISSING_RANGE_LABEL}" and status as "unknown". Return overallSummary, plainLanguageExplanation for each test, importantPoints (3 to 5 neutral key points), and doctorQuestions in ${langOption.geminiLanguageName}:\n\n${JSON.stringify(formattedRows, null, 2)}`
  );

  // Deterministically enforce missing reference range handling for any blank manual row
  return {
    ...analysis,
    tests: analysis.tests.map((test, idx) => {
      const sourceEntry = entries[idx];
      if (sourceEntry && !sourceEntry.referenceRange.trim()) {
        return {
          ...test,
          referenceRange: MISSING_RANGE_LABEL,
          status: 'unknown',
        };
      }
      return test;
    }),
  };
}

export async function translateAnalysisResult(
  existingAnalysis: AnalysisResponse,
  language: SupportedLanguage
): Promise<AnalysisResponse> {
  const langOption = getLanguageOption(language);

  const translated = await generateStructuredAnalysis(
    `Translate and adapt the following already-extracted medical lab report explanation into clear, empathetic, plain ${langOption.geminiLanguageName}, strictly obeying all safety rules (never diagnose, never prescribe, never recommend treatments, never tell the user to ignore results).

CRITICAL ACCURACY RULE:
- Preserve every test object's exact name, value, unit, referenceRange, and status verbatim without changing numbers, units, or ranges.
- Translate/write overallSummary, each test's plainLanguageExplanation, importantPoints (3 to 5 neutral key points), and doctorQuestions in ${langOption.geminiLanguageName}.

Input JSON:
${JSON.stringify(existingAnalysis, null, 2)}`
  );

  // Guarantee exact preservation of previously extracted test names, values, units, ranges, and statuses.
  const preservedTests: AnalyzedTest[] = existingAnalysis.tests.map((orig, idx) => ({
    name: orig.name,
    value: orig.value,
    unit: orig.unit,
    referenceRange: orig.referenceRange,
    status: orig.status,
    plainLanguageExplanation:
      translated.tests[idx]?.plainLanguageExplanation ||
      orig.plainLanguageExplanation,
  }));

  return {
    tests: preservedTests.length > 0 ? preservedTests : translated.tests,
    overallSummary: translated.overallSummary,
    importantPoints: translated.importantPoints,
    doctorQuestions: translated.doctorQuestions,
  };
}

const EXTRACT_TESTS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    tests: {
      type: Type.ARRAY,
      description: 'All laboratory test rows extracted from the report.',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Exact test name printed on the report.' },
          value: { type: Type.STRING, description: 'Measured test value.' },
          unit: { type: Type.STRING, description: 'Unit of measurement, or "Not specified".' },
          referenceRange: {
            type: Type.STRING,
            description: 'Printed reference range, or "Not specified".',
          },
        },
        required: ['name', 'value', 'unit', 'referenceRange'],
      },
    },
  },
  required: ['tests'],
};

const COMPARISON_QUESTIONS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    doctorQuestions: {
      type: Type.ARRAY,
      description:
        '2 to 3 neutral, non-diagnostic questions for the patient to ask their doctor about the observed changes.',
      items: { type: Type.STRING },
    },
  },
  required: ['doctorQuestions'],
};

export async function extractReportTests(
  buffer: Buffer,
  mimeType: string
): Promise<ExtractedTestItem[]> {
  const base64Data = buffer.toString('base64');

  const response = await generateWithTransientRetry({
    model: getModelName(),
    contents: [
      {
        inlineData: {
          data: base64Data,
          mimeType,
        },
      },
      'Extract every laboratory test result from this medical report accurately. Keep the exact test name, numerical/text value, measurement unit, and reference range as printed. Do not convert units or omit tests.',
    ],
    config: {
      systemInstruction: SAFETY_SYSTEM_INSTRUCTION,
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: EXTRACT_TESTS_SCHEMA,
    },
  });

  const parsed = parseModelJson(response.text);

  const rawTests =
    parsed && typeof parsed === 'object' && Array.isArray((parsed as { tests?: unknown }).tests)
      ? (parsed as { tests: unknown[] }).tests
      : [];

  return rawTests
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      name: String(item.name ?? '').trim(),
      value: String(item.value ?? '').trim(),
      unit: String(item.unit ?? '').trim() || 'Not specified',
      referenceRange: String(item.referenceRange ?? '').trim() || 'Not specified',
    }))
    .filter((item) => item.name.length > 0 && item.value.length > 0);
}

export async function generateComparisonQuestions(
  matchedTests: ComparedTestRow[],
  unmatchedEarlier: UnmatchedTest[],
  unmatchedNewer: UnmatchedTest[],
  earlierDate: string,
  newerDate: string,
  language: SupportedLanguage = 'en'
): Promise<string[]> {
  const langOption = getLanguageOption(language);

  const summaryPayload = {
    earlierDate,
    newerDate,
    matchedTests: matchedTests.map((t) => ({
      name: t.name,
      earlierValue: t.earlierValue,
      newerValue: t.newerValue,
      unit: t.unit,
      referenceRange: t.referenceRange,
      change: t.changeLabel,
    })),
    unmatchedEarlierCount: unmatchedEarlier.length,
    unmatchedNewerCount: unmatchedNewer.length,
  };

  const response = await generateWithTransientRetry({
    model: getModelName(),
    contents: `Based on these two dated lab reports (${earlierDate} vs ${newerDate}), generate 2 to 3 neutral, non-diagnostic questions in ${langOption.geminiLanguageName} that a patient can ask their doctor about the observed value changes or shifts.

STRICT RULES:
- Generate between 2 and 3 concise questions in ${langOption.geminiLanguageName}.
- Focus neutrally on shifts (e.g., asking the doctor what might explain a change in a specific value over time, or whether follow-up testing is helpful).
- NEVER diagnose diseases, prescribe medications, recommend treatments, or tell the patient to ignore any results.

Comparison data:
${JSON.stringify(summaryPayload, null, 2)}`,
    config: {
      systemInstruction: SAFETY_SYSTEM_INSTRUCTION,
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: COMPARISON_QUESTIONS_SCHEMA,
    },
  });

  const parsed = parseModelJson(response.text);

  const questions = normalizeStringList(
    parsed && typeof parsed === 'object'
      ? (parsed as { doctorQuestions?: unknown }).doctorQuestions
      : []
  ).slice(0, 3);

  if (questions.length >= 2) {
    return questions;
  }

  return [
    'How do the changes between my earlier and newer lab results look in the context of my overall health?',
    'Are any repeat measurements or follow-up discussions recommended for the values that shifted?',
  ];
}

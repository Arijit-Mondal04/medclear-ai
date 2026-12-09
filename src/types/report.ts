export type TestStatus = 'in_range' | 'out_of_range' | 'unknown';

export interface AnalyzedTest {
  name: string;
  value: string;
  unit: string;
  referenceRange: string;
  status: TestStatus;
  plainLanguageExplanation: string;
}

export interface AnalysisResponse {
  tests: AnalyzedTest[];
  overallSummary: string;
  importantPoints: string[];
  doctorQuestions: string[];
}

export interface ManualTestEntry {
  id: string;
  name: string;
  value: string;
  unit: string;
  referenceRange: string;
}

export interface ExtractedTestItem {
  name: string;
  value: string;
  unit: string;
  referenceRange: string;
}

export type CompareDirection = 'up' | 'down' | 'flat' | 'non_numeric';

export interface ComparedTestRow {
  name: string;
  earlierValue: string;
  newerValue: string;
  unit: string;
  referenceRange: string;
  changeLabel: string;
  direction: CompareDirection;
}

export interface UnmatchedTest {
  report: 'earlier' | 'newer';
  date: string;
  name: string;
  value: string;
  unit: string;
  referenceRange: string;
}

export interface ComparisonResponse {
  earlierDate: string;
  newerDate: string;
  matchedTests: ComparedTestRow[];
  unmatchedEarlier: UnmatchedTest[];
  unmatchedNewer: UnmatchedTest[];
  doctorQuestions: string[];
}

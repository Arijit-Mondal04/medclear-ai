export type SupportedLanguage = 'en' | 'hi' | 'bn';

export interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
  locale: 'en-US' | 'hi-IN' | 'bn-IN';
  geminiLanguageName: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    locale: 'en-US',
    geminiLanguageName: 'English',
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी (Hindi)',
    locale: 'hi-IN',
    geminiLanguageName: 'Hindi (written in Devanagari script)',
  },
  {
    code: 'bn',
    label: 'Bengali',
    nativeLabel: 'বাংলা (Bengali)',
    locale: 'bn-IN',
    geminiLanguageName: 'Bengali (written in Bengali script)',
  },
] as const;

export function getLanguageOption(code: SupportedLanguage): LanguageOption {
  return (
    SUPPORTED_LANGUAGES.find((lang) => lang.code === code) ??
    SUPPORTED_LANGUAGES[0]
  );
}

export function normalizeSupportedLanguage(value: unknown): SupportedLanguage {
  if (typeof value !== 'string') return 'en';
  const normalized = value.trim().toLowerCase();
  if (normalized === 'hi' || normalized === 'hindi' || normalized === 'hi-in') {
    return 'hi';
  }
  if (
    normalized === 'bn' ||
    normalized === 'bengali' ||
    normalized === 'bangla' ||
    normalized === 'bn-in'
  ) {
    return 'bn';
  }
  return 'en';
}

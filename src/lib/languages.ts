export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  speechLocale: string;
  accents?: string[];
  codeMixedLabel?: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  {
    code: "auto",
    name: "Auto Detect",
    nativeName: "Automatic",
    speechLocale: "en-IN",
  },
  {
    code: "kn",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    speechLocale: "kn-IN",
    accents: ["Bengaluru", "Mysuru", "North Karnataka"],
    codeMixedLabel: "Kanglish (Kannada + English)",
  },
  {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    speechLocale: "hi-IN",
    codeMixedLabel: "Hinglish (Hindi + English)",
  },
  {
    code: "ta",
    name: "Tamil",
    nativeName: "தமிழ்",
    speechLocale: "ta-IN",
    codeMixedLabel: "Tanglish (Tamil + English)",
  },
  {
    code: "te",
    name: "Telugu",
    nativeName: "తెలుగు",
    speechLocale: "te-IN",
  },
  {
    code: "ml",
    name: "Malayalam",
    nativeName: "മലയാളം",
    speechLocale: "ml-IN",
  },
  {
    code: "en",
    name: "English (India)",
    nativeName: "Indian English",
    speechLocale: "en-IN",
    accents: ["Indian English"],
  },
  {
    code: "mr",
    name: "Marathi",
    nativeName: "मराठी",
    speechLocale: "mr-IN",
  },
  {
    code: "bn",
    name: "Bengali",
    nativeName: "বাংলা",
    speechLocale: "bn-IN",
  },
];

export function getLanguageMeta(code?: string): LanguageOption {
  if (!code) return SUPPORTED_LANGUAGES[0];
  const normalized = code.toLowerCase().split("-")[0];
  return (
    SUPPORTED_LANGUAGES.find((l) => l.code === normalized) ?? {
      code: normalized,
      name: code.toUpperCase(),
      nativeName: code,
      speechLocale: "en-IN",
    }
  );
}

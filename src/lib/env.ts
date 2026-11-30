const PLACEHOLDER_PATTERNS = [
  /^your[_-]/i,
  /^replace[_-]/i,
  /^placeholder/i,
  /^<.+>$/,
  /^https:\/\/your-project\.supabase\.co$/i,
];

/**
 * Returns the trimmed environment variable if set to a real value,
 * treating empty strings and .env.example placeholders as unset.
 */
export function getConfiguredEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  if (!raw) return undefined;
  if (PLACEHOLDER_PATTERNS.some((re) => re.test(raw))) return undefined;
  return raw;
}

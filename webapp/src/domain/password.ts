/**
 * Mirrors the Supabase project's password settings and the iPhone app's
 * PasswordRule. If those settings change, change both. One problem at a time.
 */
export function passwordProblem(password: string): string | null {
  if ([...password].length < 10) return "Use at least 10 characters.";
  if (!/\p{Ll}/u.test(password)) return "Include a lowercase letter.";
  if (!/\p{Lu}/u.test(password)) return "Include a capital letter.";
  if (!/\p{N}/u.test(password)) return "Include a number.";
  if (!/[^\p{L}\p{N}]/u.test(password)) return "Include a symbol, like ! or ?";
  return null;
}

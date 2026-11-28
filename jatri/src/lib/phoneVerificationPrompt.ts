const SIGN_IN_PHONE_PROMPT = "jaatri_phone_prompt_after_sign_in";

export function scheduleSignInPhonePrompt() {
  try { sessionStorage.setItem(SIGN_IN_PHONE_PROMPT, String(Date.now())); } catch {}
}

export function consumeSignInPhonePrompt() {
  try {
    const requestedAt = Number(sessionStorage.getItem(SIGN_IN_PHONE_PROMPT) || 0);
    sessionStorage.removeItem(SIGN_IN_PHONE_PROMPT);
    const age = Date.now() - requestedAt;
    return age >= 0 && age < 10 * 60_000;
  } catch { return false; }
}

export function normalizeIndianMobile(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return digits.slice(0, 10);
}

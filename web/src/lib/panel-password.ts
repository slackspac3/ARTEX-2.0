// Only new panel passwords use this policy. Existing passwords must still work at sign-in.
export function validPanelPassword(value: string): boolean {
  // Go uses Unicode code points and UTF-8 byte length. Check unpaired surrogates
  // before TextEncoder could replace one with U+FFFD.
  if (value.length > 72 || !/\P{White_Space}/u.test(value) || /[\p{Cc}\p{Cs}]/u.test(value)) return false;
  return Array.from(value).length >= 15 && new TextEncoder().encode(value).length <= 72;
}

/** PBKDF2-SHA256 password hashing on WebCrypto (browser and Node 20+). */

export const PBKDF2_ITERATIONS = 150_000
export const MIN_PASSWORD_LENGTH = 8

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2)
  for (let index = 0; index < out.length; index += 1) out[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16)
  return out
}

export function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength)
  globalThis.crypto.getRandomValues(bytes)
  return toHex(bytes)
}

export async function hashPassword(password: string, saltHex: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const subtle = globalThis.crypto.subtle
  const key = await subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits'])
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(saltHex) as BufferSource, iterations }, key, 256)
  return toHex(new Uint8Array(bits))
}

/** Constant-time comparison of two equal-purpose hex strings. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let index = 0; index < a.length; index += 1) diff |= a.charCodeAt(index) ^ b.charCodeAt(index)
  return diff === 0
}

export type PasswordProblem = 'too-short' | 'needs-letter' | 'needs-digit' | 'same-as-username'

/** Returns the first problem found, or null when the password is acceptable. */
export function checkPasswordStrength(password: string, username = ''): PasswordProblem | null {
  if (password.length < MIN_PASSWORD_LENGTH) return 'too-short'
  if (!/\p{L}/u.test(password)) return 'needs-letter'
  if (!/[\p{Nd}]/u.test(password)) return 'needs-digit'
  if (username && password.toLowerCase() === username.toLowerCase()) return 'same-as-username'
  return null
}

export const PASSWORD_PROBLEM_TEXT: Record<PasswordProblem, { fa: string; en: string }> = {
  'too-short': { fa: `رمز عبور دست‌کم ${MIN_PASSWORD_LENGTH} نویسه باشد`, en: `Password needs at least ${MIN_PASSWORD_LENGTH} characters` },
  'needs-letter': { fa: 'رمز عبور باید دست‌کم یک حرف داشته باشد', en: 'Password needs at least one letter' },
  'needs-digit': { fa: 'رمز عبور باید دست‌کم یک رقم داشته باشد', en: 'Password needs at least one digit' },
  'same-as-username': { fa: 'رمز عبور نباید با نام کاربری یکسان باشد', en: 'Password must differ from the username' },
}

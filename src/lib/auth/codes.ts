import "server-only";

import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

import { AUTH_CODE } from "@/lib/auth/roles";

export function generateCode(length: number = AUTH_CODE.LENGTH): string {
  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += randomInt(0, 10).toString(); // CSPRNG-backed
  }
  return code;
}

/**
 * Salted SHA-256 hash of the code.
 * The byte layout MUST match what the SQL RPC computes:
 *   encode(digest(code_salt || p_code, 'sha256'), 'hex')
 */
export function hashLoginCode(code: string): { salt: string; hash: string } {
  const salt = randomBytes(16).toString("hex");
  const hash = createHash("sha256").update(`${salt}${code}`).digest("hex");
  return { salt, hash };
}

export function codeMatches(input: string, salt: string, expectedHex: string): boolean {
  const actual = createHash("sha256").update(`${salt}${input}`).digest();
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}
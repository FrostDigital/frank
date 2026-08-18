import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "crypto"
import { promisify } from "util"

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, keylen: number, options: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>

const KEY_LENGTH = 64
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 }
const MAX_MEM = 64 * 1024 * 1024

/**
 * True when username/password login is enabled for this installation (AUTH_PASSWORD_LOGIN=true).
 * When disabled every user is treated as an OTP (email code) user regardless of their authMethod.
 */
export function isPasswordLoginEnabled() {
    return (process.env.AUTH_PASSWORD_LOGIN || "").trim().toLowerCase() === "true"
}

/**
 * Hash a password with scrypt (Node built-in, no native deps).
 * Format: scrypt$N$r$p$<salt base64>$<hash base64>
 */
export async function hashPassword(password: string) {
    const salt = randomBytes(16)
    const derived = await scrypt(password, salt, KEY_LENGTH, { ...SCRYPT_PARAMS, maxmem: MAX_MEM })
    return ["scrypt", SCRYPT_PARAMS.N, SCRYPT_PARAMS.r, SCRYPT_PARAMS.p, salt.toString("base64"), derived.toString("base64")].join("$")
}

export async function verifyPassword(password: string, storedHash: string | undefined) {
    if (!storedHash) return false
    const [algo, N, r, p, saltB64, hashB64] = storedHash.split("$")
    if (algo !== "scrypt" || !N || !r || !p || !saltB64 || !hashB64) return false
    const salt = Buffer.from(saltB64, "base64")
    const expected = Buffer.from(hashB64, "base64")
    const derived = await scrypt(password, salt, expected.length, { N: Number(N), r: Number(r), p: Number(p), maxmem: MAX_MEM })
    if (derived.length !== expected.length) return false
    return timingSafeEqual(derived, expected)
}

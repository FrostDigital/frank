import { collections } from "@/lib/db"
import { hashPassword } from "@/lib/password"
import { UserAuthMethod } from "@/models/user"

/**
 * Returns true if `username` is free to use for user `userId`
 * (not used as username or email by any other user).
 */
export async function isUsernameAvailable(username: string, userId?: string) {
    const existing = await collections.user.findOne({
        $or: [{ username: username }, { email: username }],
        ...(userId ? { userId: { $ne: userId } } : {}),
    })
    return !existing
}

/**
 * Builds the $set / $unset parts of a user update for auth related fields.
 * - authMethod: stored as given
 * - username: "" or undefined -> $unset, otherwise $set (already normalized by UsernameSchema)
 * - password: hashed into passwordHash when provided (non-empty)
 */
export async function buildAuthUpdate(input: { authMethod?: UserAuthMethod; username?: string | null; password?: string }) {
    const $set: Record<string, any> = {}
    const $unset: Record<string, any> = {}

    if (input.authMethod) $set.authMethod = input.authMethod

    if (input.username !== undefined) {
        if (input.username) $set.username = input.username
        else $unset.username = ""
    }

    if (input.password) {
        $set.passwordHash = await hashPassword(input.password)
    }

    return { $set, $unset }
}

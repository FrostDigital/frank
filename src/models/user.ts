import { z } from "zod";


export const UserRoleEnum = z.enum(["admin", "user"]);
export const UserTypeEnum = z.enum(["user", "key"])
export const UserAuthMethodEnum = z.enum(["otp", "password"])

// Username: optional, unique (case-insensitive, stored lowercased), 3-50 chars a-z 0-9 . _ -
export const UsernameSchema = z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(50)
    .regex(/^[a-z0-9._-]+$/, "Username may only contain a-z, 0-9, dot, underscore and dash")

export const PasswordSchema = z.string().min(8)

export const UserSchema = z.object({
    userId: z.string(),
    email: z.string().email().toLowerCase(),
    role: UserRoleEnum,
    name: z.string(),
    enabled: z.boolean(),
    type : UserTypeEnum,
    lastUsedSpaceId : z.string().optional(),
    authMethod: UserAuthMethodEnum.optional(),
    username: z.string().optional(),
})

export type User = z.infer<typeof UserSchema>
export type UserRole = z.infer<typeof UserRoleEnum>
export type UserType = z.infer<typeof UserTypeEnum>
export type UserAuthMethod = z.infer<typeof UserAuthMethodEnum>

/**
 * Fields stored on the user document that must never be returned from the API.
 * They are intentionally kept out of UserSchema; use toPublicUser() before returning users.
 */
export type UserSecrets = {
    passwordHash?: string
}

export type UserWithSecrets = User & UserSecrets

export function toPublicUser<T extends UserWithSecrets>(user: T): Omit<T, keyof UserSecrets> {
    const { passwordHash, ...rest } = user
    return rest
}



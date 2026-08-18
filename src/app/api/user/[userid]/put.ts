import { returnConflict, returnJSON, withRequestBody, withUser } from "@/lib/apiUtils"
import { collections } from "@/lib/db"
import { generateRouteInfoParams } from "@/lib/docs"
import { buildAuthUpdate, isUsernameAvailable } from "@/lib/userAuth"
import { PasswordSchema, UserAuthMethodEnum, UserRoleEnum, UsernameSchema } from "@/models/user"
import { z } from "zod"

export const PutUserItemResponseSchema = z.object({})
export const PutUserItemRequestSchema = z.object({
    name: z.string().min(3),
    email: z.string().email().toLowerCase(),
    role: UserRoleEnum,
    enabled: z.boolean(),
    authMethod: UserAuthMethodEnum.optional(),
    // Empty string clears the username
    username: UsernameSchema.or(z.literal("")).optional(),
    // When provided (non-empty) the password is replaced. Omit / empty to keep the current one.
    password: PasswordSchema.or(z.literal("")).optional(),
})

export type PutUserItemResponse = z.infer<typeof PutUserItemResponseSchema>
export type PutUserItemRequest = z.infer<typeof PutUserItemRequestSchema>

export async function PUT(req: Request, context: { params: { userid: string } }) {
    return await withUser(req, "admin", async (user) => {
        return await withRequestBody(req, PutUserItemRequestSchema, async (data) => {
            const { authMethod, username, password, ...profile } = data

            const existing = await collections.user.findOne({ email: profile.email, userId: { $ne: context.params.userid } })
            if (existing) {
                return returnConflict(`User with email ${profile.email} already exists`)
            }
            if (username && !(await isUsernameAvailable(username, context.params.userid))) {
                return returnConflict(`Username ${username} is already taken`)
            }

            const auth = await buildAuthUpdate({ authMethod, username, password })
            const update: Record<string, any> = { $set: { ...profile, ...auth.$set } }
            if (Object.keys(auth.$unset).length) update.$unset = auth.$unset

            await collections.user.updateOne({ userId: context.params.userid }, update)

            return returnJSON<PutUserItemResponse>({}, PutUserItemResponseSchema)
        })
    })
}

export const PUT_DOC: generateRouteInfoParams = {
    tags: ["user"],
    path: "/user/:userid",
    method: "put",
    summary: "Update a Frank users",
    requiresAuth: "user-jwt-token",
    params: ["userid"],
    requestSchema: PutUserItemRequestSchema,
    responseSchema: PutUserItemResponseSchema,
    responseDescription: "User updated",
    errors: {
        ERROR_CONFLICT: `User with email [email] already exists / Username [username] is already taken`
    }

}

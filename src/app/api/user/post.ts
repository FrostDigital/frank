import { returnConflict, returnJSON, withRequestBody, withUser } from "@/lib/apiUtils"
import { collections } from "@/lib/db"
import { generateRouteInfoParams } from "@/lib/docs"
import { sendWelcomeNewUser, sendWelcomeNewUserPassword } from "@/lib/mail"
import { buildAuthUpdate, isUsernameAvailable } from "@/lib/userAuth"
import { PasswordSchema, UserAuthMethodEnum, UserRoleEnum, UsernameSchema } from "@/models/user"
import { v4 as uuidv4 } from "uuid"
import { z } from "zod"

export const PostUserResponseSchema = z.object({
    userId: z.string(),
})
export const PostUserRequestSchema = z.object({
    name: z.string().min(3),
    email: z.string().email().toLowerCase(),
    role: UserRoleEnum,
    authMethod: UserAuthMethodEnum.optional(),
    username: UsernameSchema.or(z.literal("")).optional(),
    password: PasswordSchema.or(z.literal("")).optional(),
})

export type PostUserResponse = z.infer<typeof PostUserResponseSchema>
export type PostUserRequest = z.infer<typeof PostUserRequestSchema>

export async function POST(req: Request) {
    return await withUser(req, "admin", async (user) => {
        return await withRequestBody(req, PostUserRequestSchema, async (data) => {
            const { authMethod, username, password, ...profile } = data

            const existing = await collections.user.findOne({ email: profile.email })
            if (existing) {
                return returnConflict(`User with email ${profile.email} already exists`)
            }
            if (username && !(await isUsernameAvailable(username))) {
                return returnConflict(`Username ${username} is already taken`)
            }

            const auth = await buildAuthUpdate({ authMethod: authMethod || "otp", username, password })
            const created = await collections.user.create({
                ...profile,
                ...auth.$set,
                userId: uuidv4(),
                enabled: true,
                type: "user",
            })

            if (authMethod === "password") {
                await sendWelcomeNewUserPassword(profile.email)
            } else {
                await sendWelcomeNewUser(profile.email)
            }
            return returnJSON<PostUserResponse>({ userId: created!.userId }, PostUserResponseSchema)
        })
    })
}

export const POST_DOC: generateRouteInfoParams = {
    tags: ["user"],
    path: "/user",
    method: "post",
    summary: "Create a new Frank users",
    requiresAuth: "user-jwt-token",
    params: [],
    requestSchema: PostUserRequestSchema,
    responseSchema: PostUserResponseSchema,
    responseDescription: "User created",
    errors: {
        ERROR_CONFLICT: `User with email [email] already exists / Username [username] is already taken`
    }

}

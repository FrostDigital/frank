import { errorResponseSchema, returnError, returnJSON, withRequestBody } from "@/lib/apiUtils"
import { errorCodes } from "@/lib/constants"
import { collections } from "@/lib/db"
import { generateRouteInfoParams } from "@/lib/docs"
import { jwtType, sign } from "@/lib/jwt"
import { isPasswordLoginEnabled, verifyPassword } from "@/lib/password"
import { Migrate } from "@/migration/migration"
import { UserWithSecrets } from "@/models/user"
import { z } from "zod"

const requestSchema = z.object({
    // Username or e-mail address
    login: z.string().trim().toLowerCase().min(1),
    password: z.string().min(1),
})
const responseSchema = z.object({
    token: z.string(),
})

export type UserLoginPasswordPostRequest = z.infer<typeof requestSchema>
export type UserLoginPasswordPostResponse = z.infer<typeof responseSchema>

export async function POST(req: Request) {
    return await withRequestBody(req, requestSchema, async (data) => {
        if (!isPasswordLoginEnabled()) {
            return returnError({ code: errorCodes.passwordLoginDisabled, message: "Password login is not enabled", status: 404 })
        }

        const user = (await collections.user.findOne({
            $or: [{ username: data.login }, { email: data.login }],
            enabled: true,
            type: "user",
        })) as UserWithSecrets | undefined

        const valid = !!user && user.authMethod === "password" && (await verifyPassword(data.password, user.passwordHash))
        if (!valid) {
            return returnError({ code: errorCodes.invalidCredentials, message: "Invalid username or password", status: 401 })
        }

        const token = sign(jwtType.authToken, { userId: user!.userId }, { expiresIn: process.env.JWT_AUTHTOKEN_EXPIRES_IN })

        //Perform data migration
        await Migrate()

        return returnJSON<UserLoginPasswordPostResponse>({ token }, responseSchema)
    })
}

export const POST_DOC: generateRouteInfoParams = {
    tags: ["user"],
    path: "/user/login/password",
    method: "post",
    summary: "Sign in with username (or e-mail) and password. Only available when AUTH_PASSWORD_LOGIN is enabled.",
    requiresAuth: "none",
    params: [],
    requestSchema: requestSchema,
    responseSchema: responseSchema,
    responseDescription: "Auth token to use for subsequent requests",
    errors: {
        CUSTOM: [
            { statusCode: 401, description: "Invalid username or password", schema: errorResponseSchema },
            { statusCode: 404, description: "Password login is not enabled", schema: errorResponseSchema },
        ],
    },
}

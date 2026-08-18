"use client"
import TextInput from "@/components/TextInput"
import { apiClient } from "@/networking/ApiClient"
import { Box, Button, Center, Heading, Image, Link, Spinner, VStack, useToast } from "@chakra-ui/react"
import { useRouter } from "next/navigation"
import { useContext, useEffect, useState } from "react"
import { UserLoginPostRequest, UserLoginPostResponse } from "../../api/user/login/route"
import { UserLoginPasswordPostRequest, UserLoginPasswordPostResponse } from "../../api/user/login/password/post"
import { ThemeContext } from "../theme"

import { useAppStore } from "@/stores/appStore"
import { languageOptions, usePhrases } from "@/lib/lang"
import { getRuntimeConfig } from "@/lib/runtimeConfig"
import { useQueryClient } from "@tanstack/react-query"

type LoginMode = "otp" | "password"

export default function Login() {
    const router = useRouter()
    const queryClient = useQueryClient()
    const toast = useToast()
    const [email, setEmail] = useState<string>("")
    const [login, setLogin] = useState<string>("")
    const [password, setPassword] = useState<string>("")
    const [loading, setLoading] = useState<boolean>()
    const [passwordLoginEnabled, setPasswordLoginEnabled] = useState<boolean | undefined>(undefined)
    const [mode, setMode] = useState<LoginMode>("otp")
    const theme = useContext(ThemeContext);

    const { uiLanguage, setUiLanguage} = useAppStore(state=>state);
    const { t } = usePhrases(); 

    useEffect(() => {
        getRuntimeConfig().then((config) => {
            setPasswordLoginEnabled(config.PASSWORD_LOGIN_ENABLED)
            setMode(config.PASSWORD_LOGIN_ENABLED ? "password" : "otp")
        })
    }, [])

    async function loginWithEmail(email: string) {
        if (loading) return

        setLoading(true)

        try {
            const response = await apiClient.post<UserLoginPostResponse, UserLoginPostRequest>({
                path: "/user/login",
                isAuthRequired: false,
                body: {
                    email,
                    langauge : uiLanguage
                    
                },
            })

            router.push(`/login/verify?token=${response.token}&code=`)
        } catch (ex) {
            setLoading(false)
        }
    }

    async function loginWithPassword(login: string, password: string) {
        if (loading) return
        if (!login || !password) return

        setLoading(true)

        try {
            const response = await apiClient.post<UserLoginPasswordPostResponse, UserLoginPasswordPostRequest>({
                path: "/user/login/password",
                isAuthRequired: false,
                body: {
                    login,
                    password,
                },
            })

            localStorage.setItem("FRANK_AUTH_TOKEN", response.token)
            queryClient.removeQueries(["profile"])
            router.push(`/`)
        } catch (ex) {
            toast({
                title: t("login_password_error_title"),
                description: t("login_password_error_description"),
                status: "error",
                position: "bottom-right",
            })
            setLoading(false)
        }
    }


    return (
        <>
            <Image src={theme!.horizontalLogo} w="150px" position={"fixed"} right="20px" top="20px"></Image>
            <Box position={"fixed"} left="20px" top="20px" width="200px">
                <TextInput type="select" options={languageOptions} value={uiLanguage} onChange={setUiLanguage}></TextInput>
            </Box>
            <Center w="100%" h="100vh">
                <Box bg={"white"} padding={20} width="600px">
                    {passwordLoginEnabled === undefined ? (
                        <Center>
                            <Spinner colorScheme="blue"></Spinner>
                        </Center>
                    ) : (
                        <VStack spacing={10} alignItems={"flex-start"} w="100%">
                            <Heading>{t("login_heading")}</Heading>

                            {mode === "password" ? (
                                <>
                                    <TextInput
                                        value={login}
                                        disabled={loading}
                                        subject={t("login_password_login")}
                                        onChange={setLogin}
                                        focus={true}
                                        onSubmit={() => {
                                            loginWithPassword(login, password)
                                        }}
                                        placeholder="john.doe"
                                    />
                                    <TextInput
                                        value={password}
                                        disabled={loading}
                                        subject={t("login_password")}
                                        type="password"
                                        onChange={setPassword}
                                        onSubmit={(value) => {
                                            loginWithPassword(login, value)
                                        }}
                                    />

                                    <Button colorScheme={"green"} w="100%" isDisabled={loading || !login || !password} isLoading={loading} onClick={() => loginWithPassword(login, password)}>
                                        {t("login_password_button")}
                                    </Button>

                                    <Link fontSize="14px" color="gray.500" onClick={() => setMode("otp")}>
                                        {t("login_switch_to_otp")}
                                    </Link>
                                </>
                            ) : (
                                <>
                                    <TextInput
                                        value={email}
                                        disabled={loading}
                                        subject={t("login_email")}
                                        onChange={setEmail}
                                        focus={true}
                                        onSubmit={(value) => {
                                            loginWithEmail(value)
                                        }}
                                        placeholder="email@example.com"
                                    />

                                    <Button colorScheme={"green"} w="100%" isDisabled={loading} isLoading={loading} onClick={() => loginWithEmail(email)}>
                                        {t("login_button")}
                                    </Button>

                                    {passwordLoginEnabled && (
                                        <Link fontSize="14px" color="gray.500" onClick={() => setMode("password")}>
                                            {t("login_switch_to_password")}
                                        </Link>
                                    )}
                                </>
                            )}
                        </VStack>
                    )}
                </Box>
            </Center>
        </>
    )
}

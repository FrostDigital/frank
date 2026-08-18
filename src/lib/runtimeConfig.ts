let configCache: RuntimeConfig | null = null

export interface RuntimeConfig {
    FOLDER_DELETE_MODE: "DETACH" | "CASCADE" | "PROMPT"
    PASSWORD_LOGIN_ENABLED: boolean
}

const defaultConfig: RuntimeConfig = {
    FOLDER_DELETE_MODE: "DETACH",
    PASSWORD_LOGIN_ENABLED: false,
}

export async function getRuntimeConfig(): Promise<RuntimeConfig> {
    if (configCache) {
        return configCache
    }

    try {
        const response = await fetch("/api/runtime-config", {
            cache: "no-store",
        })
        const config = await response.json()
        configCache = { ...defaultConfig, ...config }
        return configCache!
    } catch (error) {
        console.error("Failed to load runtime config:", error)
        // Return defaults if config fetch fails
        return defaultConfig
    }
}

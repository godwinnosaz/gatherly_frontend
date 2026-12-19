/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_PLATFORM_OWNER_SETUP_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

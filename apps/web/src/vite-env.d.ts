/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_PROJECT_NAME?: string;
  readonly VITE_COMPANY_NAME?: string;
}

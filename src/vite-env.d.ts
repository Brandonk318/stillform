/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_STRIPE_CHECKOUT_MONTHLY_URL?: string;
  readonly VITE_STRIPE_CHECKOUT_ANNUAL_URL?: string;
  readonly VITE_STRIPE_PORTAL_URL?: string;
  readonly VITE_SUPPORT_EMAIL?: string;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

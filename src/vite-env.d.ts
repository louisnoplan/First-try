declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** Name für die Datenschutzerklärung (in Vercel setzen, nicht geheim) */
  readonly VITE_CONTACT_NAME?: string;
  /** Kontakt-E-Mail für die Datenschutzerklärung */
  readonly VITE_CONTACT_EMAIL?: string;
}

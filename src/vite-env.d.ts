interface ImportMetaEnv {
  readonly PROD: boolean;
  readonly VITE_API_BASE_URL?: string;
  readonly BINOTE_CATEGORY_PREVIEW: boolean;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

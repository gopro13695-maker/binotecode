import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const { VITE_API_BASE_URL } = loadEnv(mode, process.cwd(), 'VITE_');
  // A protected release candidate without a configured API can still show the
  // real category taxonomy for design review. Other builds must not fall back.
  const allowed = mode === 'visual-preview' || (
    process.env.VERCEL_ENV === 'preview' &&
    process.env.VERCEL_GIT_COMMIT_REF === 'binote/release-candidate'
  );
  return { define: { 'import.meta.env.BINOTE_CATEGORY_PREVIEW': JSON.stringify(allowed && !VITE_API_BASE_URL?.trim()) } };
});

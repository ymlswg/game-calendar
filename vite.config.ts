import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"]
  },
  clearScreen: false,
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
    proxy: {
      "/official/arknights/news": { target: "https://ak.hypergryph.com", changeOrigin: true, rewrite: (path) => path.replace("/official/arknights", "") },
      "/official/endfield/news": { target: "https://endfield.hypergryph.com", changeOrigin: true, rewrite: (path) => path.replace("/official/endfield", "") }
    },
    watch: {
      ignored: ["**/src-tauri/target/**", "**/.runtime/**", "**/.cargo-home/**", "**/.npm-cache/**", "**/github-release/**", "**/releases/**", "**/待手动删除-*/**", "**/preview/qa-*", "**/preview/verify-*"]
    }
  },
  envPrefix: ["VITE_", "TAURI_"]
});

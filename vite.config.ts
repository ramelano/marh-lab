import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Build stamp: unique per CI run (a re-run with a new VITE_AUTH_MODE gets a new id).
const env = (globalThis as any).process?.env || {};
const BUILD_ID: string = env.GITHUB_SHA
  ? [String(env.GITHUB_SHA).slice(0, 12), env.GITHUB_RUN_ID || "0", env.GITHUB_RUN_ATTEMPT || "1"].join("-")
  : "local-" + Date.now();

function versionStamp(): Plugin {
  return {
    name: "marhlab-version-stamp",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ build: BUILD_ID, builtAt: new Date().toISOString() }) + "\n" });
    },
  };
}

export default defineConfig(({ command }) => ({
  base: "./",
  plugins: [react(), tailwindcss(), versionStamp()],
  define: {
    __BUILD_ID__: JSON.stringify(command === "build" ? BUILD_ID : "dev"),
  },
  build: {
    rollupOptions: {
      output: {
        // Değişmeyen kütüphaneler ayrı dosyada: tarayıcı önbelleği her sürümde yeniden indirmez, paralel yüklenir.
        manualChunks: {
          react: ["react", "react-dom", "react-dom/client"],
          supabase: ["@supabase/supabase-js"],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    open: true,
  },
}));

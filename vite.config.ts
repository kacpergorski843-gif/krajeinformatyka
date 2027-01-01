import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

const appBuildId =
  process.env.CF_PAGES_COMMIT_SHA ??
  process.env.GITHUB_SHA ??
  process.env.COMMIT_REF ??
  Date.now().toString(36);

export default defineConfig(({ command }) => ({
  plugins: [
    // Preview must start without credentials for a remote Cloudflare session.
    // This only affects local bindings; production Worker bindings stay intact.
    cloudflare({
      viteEnvironment: { name: "ssr" },
      remoteBindings: false,
      // The preview's workerd binary supports dates up to 2026-09-25.
      // Keep Wrangler's production compatibility date for deployment builds.
      config: command === "serve" ? { compatibility_date: "2026-09-25" } : {},
    }),
    tanstackStart({
      server: { entry: "server" },
    }),
    react(),
    tailwindcss(),
    tsconfigPaths(),
  ],
  define: {
    __APP_BUILD_ID__: JSON.stringify(appBuildId),
  },
}));

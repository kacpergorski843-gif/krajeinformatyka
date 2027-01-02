import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";

// The repository's default backend is the target Supabase project.
// Explicit VITE_* build variables may still override these defaults per environment.
const supabaseUrl = process.env.VITE_SUPABASE_URL ?? "https://okgmokxndszzsugqlypm.supabase.co";
const supabasePublishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_IYBCath5vUd8LqCszqOZOQ_fPwTlKYY";

const appBuildId =
  process.env.GITHUB_SHA ??
  process.env.COMMIT_REF ??
  Date.now().toString(36);

export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  vite: {
    plugins: [mcpPlugin()],
    define: {
      __APP_BUILD_ID__: JSON.stringify(appBuildId),
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(supabaseUrl),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(supabasePublishableKey),
    },
  },
});

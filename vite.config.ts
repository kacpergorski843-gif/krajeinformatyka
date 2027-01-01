import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";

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
    },
  },
});

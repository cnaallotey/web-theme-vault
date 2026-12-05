import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";
import vinext from "vinext";

export default defineConfig({
  plugins: [
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
      // Same local storage folder as the Delivery Worker (`wrangler dev --persist-to`),
      // so config the dashboard writes to KV is what the Delivery Worker serves.
      persistState: { path: "../../.wrangler/state" },
      // Local resources only: never connect bindings to a Cloudflare account.
      remoteBindings: false,
    }),
  ],
});

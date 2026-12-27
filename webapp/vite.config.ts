import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    // The Content-Security-Policy in netlify.toml allows files from this site
    // only, so nothing may be inlined as a data: URL.
    assetsInlineLimit: 0,
  },
});

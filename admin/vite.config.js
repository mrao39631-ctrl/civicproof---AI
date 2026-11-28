import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The admin dashboard is its own Vercel project; the dev server is loopback only.
export default defineConfig({
  plugins: [react()],
  server: { host: "127.0.0.1", port: 5174 },
});

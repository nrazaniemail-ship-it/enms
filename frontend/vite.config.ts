import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/enms/",
  plugins: [react()],
  server: { proxy: { "/v1": "http://localhost:8000" } },
});

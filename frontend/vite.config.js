import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

//richieste che iniziano con /api vengono proxyate al backend, che gira sulla porta 8000
export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 700,
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://backend:8000",
        changeOrigin: true,
      },
    },
  },
});

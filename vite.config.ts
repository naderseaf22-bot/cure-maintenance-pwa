import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "نظام إدارة ومتابعة صيانة مستشفى كيور",
        short_name: "صيانة كيور",
        description: "نظام إدارة أوامر الشغل والصيانة لمستشفى كيور - يعمل بدون إنترنت",
        theme_color: "#000000",
        background_color: "#000000",
        display: "standalone",
        dir: "rtl",
        lang: "ar",
        icons: [
          {
            src: "favicon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable"
          }
        ]
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico}"]
      }
    })
  ]
});

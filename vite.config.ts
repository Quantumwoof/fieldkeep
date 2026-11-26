import { defineConfig } from "vitest/config";
import { VitePWA } from "vite-plugin-pwa";

const isTest = !!process.env.VITEST;

export default defineConfig({
  plugins: isTest
    ? []
    : [
        VitePWA({
          registerType: "autoUpdate",
          includeAssets: ["favicon.svg", "icons/icon-192.png", "icons/icon-512.png"],
          manifest: {
            name: "FieldKeep",
            short_name: "FieldKeep",
            description:
              "Raw interviews stay on the device. Clean briefings leave only when you say so.",
            theme_color: "#1c3d34",
            background_color: "#f4f1ea",
            display: "standalone",
            start_url: "/",
            scope: "/",
            icons: [
              { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
              {
                src: "icons/icon-512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "any maskable",
              },
            ],
          },
          workbox: {
            globPatterns: ["**/*.{js,css,html,svg,png,webmanifest}"],
            navigateFallback: "/index.html",
            runtimeCaching: [],
          },
        }),
      ],
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    restoreMocks: true,
    clearMocks: true,
  },
});

import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";
import { facebookMetadata, facebookPageUrl } from "./scripts/facebook-metadata.mjs";
import { version } from './package.json';
import { compactRawJson } from "./scripts/compact-raw-json.mjs";

/** Heavy generation matrices: Linux CI only. */
const INTEGRATION_TESTS = [
  "src/world/seasonCoverage.test.ts",
  "src/world/district.test.ts",
  "src/world/campaignLayout.test.ts",
  "src/world/urbanGeography.test.ts",
  "src/world/terrain.test.ts",
  "src/world/terrainFeatures.test.ts",
  "src/world/nhood.test.ts",
  "src/world/dressing.test.ts",
  "src/world/fields.test.ts",
  "src/world/roads.test.ts",
  "src/world/parcels.test.ts",
  "src/world/buildingDefinitions.test.ts",
  "src/world/migrationBaseline.test.ts",
  "src/world/archetype.test.ts",
  "src/world/campaignPlacement.test.ts",
  "src/world/campaignComposition.test.ts",
  "src/world/biomes.test.ts",
  "src/world/contentScale.test.ts",
  "src/render/WorldRenderer.test.ts",
  "src/render/forestCanopy.test.ts",
  "src/world/landforms.test.ts",
];

const SOAK_TESTS = ["src/sim/soak.test.ts"];
const BENCH_TESTS = ["src/sim/bench.test.ts", "src/render/denseCityBench.test.ts", "src/render/chugBench.test.ts"];
const NON_GAME_PAGES = ["/designer/", "/privacy/", "/terms/"];
/** Vendor and data chunks, by the module paths that belong in each. */
const VENDOR_CHUNKS: [string, string[]][] = [
  // Shared dynamic import helper must not pull Pixi into the legal pages.
  ["preload", ["vite/preload-helper"]],
  ["pixi", ["node_modules/pixi.js", "node_modules/@pixi/"]],
  ["analytics", ["node_modules/@vercel/analytics"]],
  ["buildings", ["/src/world/data/"]],
  // Dozer, road vehicles, traffic and rail cars: split from `town` to keep that chunk under its limit.
  ["vehicles", ["/src/vehicle/"]],
  // Vertex sampling, drainage and pad fitting are shared by terrain planning, contact and rendering.
  // Keep clamp and pointBounds here too. Otherwise relief imports them from vehicles,
  // which already depends on the terrain samplers in relief.
  ["relief", ["/src/game/math.ts", "/src/world/elevation.ts", "/src/world/geography.ts", "/src/world/terracing.ts", "/src/world/footprint.ts", "/src/world/groundCondition.ts", "/src/world/climate.ts"]],
  // Building detail and paint helpers shared by the town renderer and gameplay artwork.
  ["finishes", ["/src/render/palette.ts", "/src/render/civicStyle.ts", "/src/render/buildingLod.ts", "/src/render/lighting.ts"]],
];

const testShared = {
  environment: "node" as const,
  pool: "forks" as const,
};

export default defineConfig({
  define: {
    "import.meta.env.VITE_DEPLOY_ENV": JSON.stringify(process.env.VERCEL_ENV ?? ""),
    "import.meta.env.VITE_FACEBOOK_PAGE_URL": JSON.stringify(facebookPageUrl(process.env.FACEBOOK_PAGE_URL, process.env.REQUIRE_FACEBOOK_APP_ID === "1")) },
  plugins: [compactRawJson(), {
    name: 'facebook-app-metadata',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify({ version, commit: process.env.DEPLOY_SHA || 'local' }) });
    },
    transformIndexHtml(_html, context) {
      // Only the game page carries the Facebook app metadata.
      if (NON_GAME_PAGES.some(page => context.path.startsWith(page))) return [];
      return facebookMetadata(process.env.FACEBOOK_APP_ID, process.env.REQUIRE_FACEBOOK_APP_ID === '1');
    },
  }, VitePWA({
    registerType: 'prompt',
    injectRegister: false,
    filename: 'sw.js',
    manifest: false,
    includeManifestIcons: false,
    workbox: {
      importScripts: ['/designer-offline.js'],
      globPatterns: ['index.html', 'assets/**/*.{js,css}', 'pwa/*.png', 'messenger/*.webp', 'brand/favicon.ico', 'brand/Columbia-Cloudworks-Icon-Small.png', 'manifest.webmanifest', 'build.json', 'atlas/*.{json,webp,txt}', 'atlas/prints/*.webp'],
      // Old print paths are content-revisioned by the precache. The generated
      // collection keeps its query version and is fetched only on selection.
      ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^v$/],
      runtimeCaching: [{
        urlPattern: ({ sameOrigin, url }) => sameOrigin && /^\/atlas\/photos\/gn-\d+\.webp$/.test(url.pathname),
        handler: 'CacheFirst',
        options: {
          cacheName: 'permit-denied-postcards-v1',
          expiration: { maxEntries: 40 },
          cacheableResponse: { statuses: [200] },
        },
      }],
      globIgnores: [
        '**/designer/**',
        '**/privacy/**',
        '**/terms/**',
        '**/social/**',
        '**/assets/designer-*',
        '**/assets/logo-*',
        '**/assets/designerMap-*',
        '**/assets/storage-*',
        // The game imports privacy-*.js and its CSS at boot. Only the standalone
        // page above and its legal-* entry are outside the offline game shell.
        '**/assets/legal-*',
        '**/assets/assetCapture-*',
        '**/assets/isolateLot-*',
        '**/assets/chrome-*',
      ],
      navigateFallback: 'index.html',
      navigateFallbackAllowlist: [/^\/($|\?)/],
      navigateFallbackDenylist: [/^\/designer(?:\/|$)/, /^\/privacy(?:\/|$)/, /^\/terms(?:\/|$)/],
      cleanupOutdatedCaches: true,
      skipWaiting: false,
      clientsClaim: false,
      maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
    },
    devOptions: { enabled: false },
  })],
  // Generated capture galleries are not application entry points.
  optimizeDeps: { entries: ["index.html"], include: ["dompurify"] },
  server: {
    watch: { ignored: ["**/artifacts/**", "**/docs/visual-verification/**"] },
    host: true,
    port: 5173,
    strictPort: true,
    // Codespaces serves the forwarded port at https://<name>-5173.app.github.dev on 443, so the
    // HMR websocket must use 443 rather than the dev server's own port.
    ...(process.env.CODESPACES === "true" ? { hmr: { clientPort: 443 } } : {}),
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    minify: "terser",
    terserOptions: { ecma: 2022, compress: { passes: 3 } },
    target: "es2022",
    // Pixi (~579 kB) and authored building JSON (~624 kB) are the documented
    // oversized-chunk exceptions; other application splits stay smaller.
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      input: { game: 'index.html', designer: 'designer/index.html', privacy: 'privacy/index.html', terms: 'terms/index.html' },
      output: {
        manualChunks(id) {
          const normalized = id.replaceAll("\\", "/");
          // Only the lazy Skunkworks kit uses attachment state machines.
          if (normalized.endsWith("/src/vehicle/attachments.ts")) return "attachmentActions";
          return VENDOR_CHUNKS.find(([, paths]) => paths.some(part => normalized.includes(part)))?.[0];
        },
      },
    },
  },
  test: {
    ...testShared,
    // Off unless --coverage.enabled; scripts/fallow-health.mjs feeds it to `fallow health`.
    coverage: { provider: "v8", include: ["src/**"], reporter: ["json"], reportsDirectory: "coverage/vitest" },
    projects: [
      {
        extends: true,
        test: {
          ...testShared,
          name: "unit",
          setupFiles: ["./scripts/unit-progress.mjs"],
          include: ["src/**/*.test.ts"],
          exclude: [...INTEGRATION_TESTS, ...SOAK_TESTS, ...BENCH_TESTS],
          testTimeout: 30_000,
          hookTimeout: 30_000,
          teardownTimeout: 30_000,
        },
      },
      {
        extends: true,
        test: {
          ...testShared,
          name: "integration",
          include: INTEGRATION_TESTS,
          testTimeout: 240_000,
          hookTimeout: 240_000,
          teardownTimeout: 240_000,
        },
      },
      {
        extends: true,
        test: {
          ...testShared,
          name: "soak",
          include: SOAK_TESTS,
          maxWorkers: 1,
          fileParallelism: false,
          testTimeout: 360_000,
          hookTimeout: 360_000,
          teardownTimeout: 360_000,
        },
      },
      {
        extends: true,
        test: {
          ...testShared,
          name: "bench",
          include: BENCH_TESTS,
          maxWorkers: 1,
          fileParallelism: false,
          testTimeout: 120_000,
          hookTimeout: 120_000,
          teardownTimeout: 120_000,
        },
      },
    ],
  },
});

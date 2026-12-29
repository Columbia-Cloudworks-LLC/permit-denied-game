import { createServer, type Plugin, type ViteDevServer } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";
import { facebookMetadata, facebookPageUrl } from "./scripts/facebook-metadata.mjs";
import { version } from './package.json';
import { compactRawJson } from "./scripts/compact-raw-json.mjs";

/** Heavy generation matrices. Windows also runs the cross-mode map checks. */
const INTEGRATION_TESTS = [
  "src/world/seasonCoverage.test.ts",
  "src/world/district.test.ts",
  "src/world/campaignLayout.test.ts",
  "src/world/campaignMaps.test.ts",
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
const deploySha = process.env.DEPLOY_SHA || 'local';
const NON_GAME_PAGES = ["/designer/", "/privacy/", "/terms/"];
/** Vendor and data chunks, by the module paths that belong in each. */
const VENDOR_CHUNKS: [string, string[]][] = [
  // Shared dynamic import helper must not pull Pixi into the legal pages.
  ["preload", ["vite/preload-helper"]],
  // Keep common scene primitives together. Grouping all of Pixi here also
  // pulls its optional WebGPU and Canvas renderers into every WebGL session.
  ["pixi", ["node_modules/pixi.js/lib/scene/graphics/shared/Graphics.mjs", "node_modules/pixi.js/lib/scene/container/Container.mjs"]],
  ["analytics", ["node_modules/@vercel/analytics"]],
  ["buildings", ["/src/world/data/"]],
  // Dozer, road vehicles, traffic and rail cars: split from `town` to keep that chunk under its limit.
  ["vehicles", ["/src/vehicle/"]],
  // The atlas shows clock, payout and response information before any simulation.
  ["districtRules", ["/src/game/campaign.ts", "/src/game/authority.ts"]],
  // Title preferences use these helpers without loading traffic and demolition.
  ["climate", ["/src/game/rng.ts", "/src/world/season.ts", "/src/world/biomes.ts", "/src/world/climate.ts"]],
  // Keep clamp and pointBounds with terrain sampling to avoid a cycle with vehicles.
  ["relief", ["/src/game/math.ts", "/src/world/elevation.ts", "/src/world/geography.ts", "/src/world/terracing.ts", "/src/world/footprint.ts", "/src/world/groundCondition.ts"]],
  // Building detail and paint helpers shared by the town renderer and gameplay artwork.
  ["finishes", ["/src/render/palette.ts", "/src/render/civicStyle.ts", "/src/render/buildingLod.ts", "/src/render/lighting.ts"]],
];

/** Evaluate the small card data export using the same code as the tests. The
 * browser gets only the facts, so a new plan never needs a second hand-edited
 * entry and its rendering imports cannot become dependencies of the map. */
function atlasCards(): Plugin {
  let dev: ViteDevServer | undefined;
  return {
    name: 'atlas-plan-cards',
    configureServer(server) { dev = server; },
    async load(id, options) {
      if (options?.ssr || !id.endsWith('/src/world/planCards.ts')) return;
      const server = dev ?? await createServer({
        configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true },
        server: { middlewareMode: true, hmr: false, watch: null },
      });
      try {
        const { planCards } = await server.ssrLoadModule('/src/world/planCards.ts');
        return 'export const planCards = ' + JSON.stringify(planCards) + ';';
      } finally {
        if (!dev) await server.close();
      }
    },
  };
}

const testShared = {
  environment: "node" as const,
  pool: "forks" as const,
};

export default defineConfig({
  define: {
    "import.meta.env.VITE_DEPLOY_SHA": JSON.stringify(deploySha),
    "import.meta.env.VITE_DEPLOY_ENV": JSON.stringify(process.env.VERCEL_ENV ?? ""),
    "import.meta.env.VITE_FACEBOOK_PAGE_URL": JSON.stringify(facebookPageUrl(process.env.FACEBOOK_PAGE_URL, process.env.REQUIRE_FACEBOOK_APP_ID === "1")) },
  plugins: [atlasCards(), compactRawJson(), {
    name: 'facebook-app-metadata',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify({ version, commit: deploySha }) });
    },
    transformIndexHtml(_html, context) {
      // Only the game page carries the Facebook app metadata.
      if (NON_GAME_PAGES.some(page => context.path.startsWith(page))) return [];
      return facebookMetadata(process.env.FACEBOOK_APP_ID, process.env.REQUIRE_FACEBOOK_APP_ID === '1');
    },
  }, VitePWA({
    strategies: 'injectManifest',
    srcDir: 'src/pwa',
    injectRegister: false,
    filename: 'sw.js',
    manifest: false,
    includeManifestIcons: false,
    injectManifest: {
      rollupFormat: 'iife',
      globPatterns: ['index.html', 'assets/**/*.{js,css,mp3}', 'pwa/*.png', 'messenger/*.webp', 'brand/favicon.ico', 'brand/Columbia-Cloudworks-Icon-Small.png', 'manifest.webmanifest', 'build.json', 'atlas/*.{json,webp,txt}', 'atlas/prints/*.webp'],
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
      maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
    },
    devOptions: { enabled: false },
  })],
  // Keep galleries out of discovery. Prebundle Pixi on the dev server so the
  // first trip doesn't trigger a dependency reload after leaving the title.
  optimizeDeps: { entries: ["index.html"], include: ["dompurify", "pixi.js"] },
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
    // The browser budget also checks individual chunks on the route into play.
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

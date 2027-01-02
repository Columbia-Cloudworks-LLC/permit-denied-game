import { glob, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createServer, type Plugin, type ViteDevServer } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";
import { facebookMetadata, facebookPageUrl } from "./scripts/facebook-metadata.mjs";
import { version } from './package.json';
import { reelAssets } from "./scripts/attract/pack.mjs";
import { compactRawJson, placeRowsModule } from "./scripts/compact-raw-json.mjs";

/** Heavy generation matrices. Windows also runs the cross-mode map checks. */
const INTEGRATION_TESTS = [
  "src/world/seasonCoverage.test.ts",
  "src/world/district.test.ts",
  "src/world/campaignLayout.test.ts",
  "src/world/estateDistrict.test.ts",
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
      const places = !dev && id.endsWith('/src/world/places.ts');
      if (options?.ssr || (!places && !id.endsWith('/src/world/planCards.ts'))) return;
      const server = dev ?? await createServer({
        configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true },
        server: { middlewareMode: true, hmr: false, watch: null },
      });
      try {
        if (places) {
          const { PLACES } = await server.ssrLoadModule('/src/world/places.ts');
          return placeRowsModule(PLACES);
        }
        const { planCards } = await server.ssrLoadModule('/src/world/planCards.ts');
        return 'export const planCards = ' + JSON.stringify(planCards) + ';';
      } finally {
        if (!dev) await server.close();
      }
    },
  };
}

/** A Vitest worker otherwise has to request and evaluate a separate module
 * for every raw file, even when the Vite server has already transformed it.
 * Transfer the two static dictionaries independently, preserving the lazy
 * landmark boundary. All parsing, validation and registration stay in the
 * worker. Keep ordinary Vite globs for the source-of-truth content tests. */
function testPackages(): Plugin {
  return {
    name: "test-package-batches",
    apply: "serve",
    enforce: "pre",
    async load(id) {
      const building = id.endsWith("/src/world/data/buildings/packages.ts");
      if (!building && !id.endsWith("/src/world/landmarkFiles.ts")) return;
      const world = building ? join(dirname(id), "../..") : dirname(id);
      const folder = building ? "data/buildings" : "landmarkData";
      const files: string[] = [];
      for await (const file of glob(folder + "/**/*.{building,layout}.json", { cwd: world })) {
        files.push(file.replaceAll("\\", "/"));
      }
      const entries = await Promise.all(files.sort().map(async file => {
        const path = join(world, file);
        this.addWatchFile(path);
        return ["./" + file, await readFile(path, "utf8")];
      }));
      const name = building ? "buildingPackages" : "landmarkPackages";
      return "export const " + name + " = " + JSON.stringify(Object.fromEntries(entries)) + ";";
    },
  };
}

const testShared = {
  environment: "node" as const,
  pool: "forks" as const,
};

/** esbuild leaves whitespace and line comments inside shader strings.
 * Only mark single-level templates with plain substitutions. Keep directives
 * line-oriented and never join adjacent operators or identifiers. */
function compactShaders(): Plugin {
  return {
    name: 'compact-glsl',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('/src/render/') || !code.includes('/* glsl */')) return;
      return code.replace(/\/\* glsl \*\/\s*`([^`]*)`/g, (source, body: string) => {
        if (/[#\\]/.test(body)) return source;
        // Interpolations are JavaScript. Compact only the shader segments.
        const parts = body.split(/(\$\{[^{}]*\})/g);
        if (parts.some((s,i) => !(i%2) && s.includes('${'))) return source;
        return '`' + parts.map((s,i) => i%2 ? s : s.replace(/\/\/[^\n]*/g, '')
          .replace(/\s+/g, ' ').replace(/ *([,;(){}?:\[\]]) */g, '$1')
          .replace(/([\w.)\]]) +([=*+\/<>-]) +(?=[\w.(])/g, '$1$2')).join('') + '`';
      });
    },
  };
}

export default defineConfig({
  define: {
    __TITLE_CUES__: JSON.stringify(reelAssets(version, deploySha).cues),
    "import.meta.env.VITE_DEPLOY_SHA": JSON.stringify(deploySha),
    "import.meta.env.VITE_DEPLOY_ENV": JSON.stringify(process.env.VERCEL_ENV ?? ""),
    "import.meta.env.VITE_FACEBOOK_PAGE_URL": JSON.stringify(facebookPageUrl(process.env.FACEBOOK_PAGE_URL, process.env.REQUIRE_FACEBOOK_APP_ID === "1")) },
  plugins: [process.env.VITEST && testPackages(), atlasCards(), compactRawJson(), compactShaders(), {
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
    minify: "esbuild",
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
    slowTestThreshold: 300, // Keep local warnings and the PR report on the same boundary.
    // Off unless --coverage.enabled; scripts/fallow-health.mjs feeds it to `fallow health`.
    coverage: { provider: "v8", include: ["src/**"], reporter: ["json"], reportsDirectory: "coverage/vitest" },
    projects: [
      {
        extends: true,
        test: {
          ...testShared,
          name: "unit",
          // The game suites drive happy-dom and the same simulation modules
          // as the Node suites. Reuse the Node transform graph, including
          // lazy imports, instead of transforming each module twice.
          testTransformMode: { ssr: ["**/game/Game*.test.ts"] },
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

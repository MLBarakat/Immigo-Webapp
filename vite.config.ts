/// <reference types="vitest" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createReadStream, existsSync } from 'fs';
import { resolve } from 'path';

/**
 * Vite 6 rewrites dynamic imports with runtime URLs to `import(url?import)` so
 * the dev server can transform them. onnxruntime-web resolves its WASM glue
 * from `public/assets/js/` at runtime, so that rewrite points at a public file
 * and Vite throws "This file is in /public ... should not be imported from
 * source code" — which kills voice/model setup and leaves the dev error
 * overlay over the whole app.
 *
 * Serve those public glue modules as-is in dev. Production is unaffected: the
 * files are copied verbatim and imported without the query.
 */
function servePublicOrtGlue(): Plugin {
  const publicDir = resolve(__dirname, 'public');
  return {
    name: 'immigo:serve-public-ort-glue',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const requestUrl = request.url ?? '';
        if (!requestUrl.includes('?import')) return next();
        const pathname = requestUrl.split('?')[0];
        if (!/^\/assets\/js\/ort-wasm-[\w.-]+\.mjs$/.test(pathname)) return next();
        const filePath = resolve(publicDir, `.${pathname}`);
        if (!filePath.startsWith(publicDir) || !existsSync(filePath)) return next();
        response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        response.setHeader('Cache-Control', 'no-cache');
        createReadStream(filePath).pipe(response);
      });
    },
  };
}

/**
 * Authoritative Application Bundling Engine & Production Tuning Definition.
 * Hardened to handle multi-threaded WebAssembly matrices, background Workers, and split asset loads.
 */
export default defineConfig(({ mode }) => ({
  plugins: [react(), servePublicOrtGlue()],

  resolve: {
    alias: {
      // Establish strict absolute import pathways across project directories
      '@': resolve(__dirname, './src'),
    },
  },

  // Prevents third-party ML runtimes from throwing fatal ReferenceErrors in the browser
  define: {
    'process.env': {},
    'global': 'globalThis',
  },

  server: {
    port: 3000,
    strictPort: true,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Access-Control-Allow-Origin': '*',
    },
  },

  preview: {
    port: 3000,
    strictPort: true,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },

  worker: {
    format: 'es',
    plugins: () => [react()],
  },

  // Isolates Vitest from Playwright E2E suites to prevent pipeline crashes
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: [
      'src/**/*.{test,spec}.{ts,tsx}',
      'tests/**/*.{test,spec}.{ts,tsx}',
      'amplify/functions/**/__tests__/**/*.{test,spec}.ts',
      'eval/**/__tests__/**/*.{test,spec}.ts',
    ],
    exclude: [
      'node_modules',
      '**/node_modules/**',
      'amplify/**/node_modules/**',
      'dist',
      'tests/e2e/**/*',
      // Playwright specs: they import @playwright/test, which cannot run
      // inside Vitest. `npx playwright test` is their runner.
      'tests/ui-agent/**/*',
      // Timing-sensitive (p95 ≤ 50 ms). Excluded from the default run; `npm run test:perf` uses --mode perf to include it.
      ...(mode === 'perf' ? [] : ['**/performance.test.ts']),
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      reportsDirectory: './coverage',
      all: true,
      include: [
        'src/**/*.{ts,tsx}',
        'amplify/functions/**/*.ts',
      ],
      exclude: [
        '**/*.d.ts',
        '**/__tests__/**',
        '**/*.test.*',
        '**/*.spec.*',
        'src/main.tsx',
        'src/gallery/**',
        'src/vite-env.d.ts',
        'src/types/**',
        'src/workers/**',
        'amplify/functions/**/resource.ts',
        'public/**',
        'eval/**',
        'tests/**',
        '**/*.config.*',
        'scripts/**',
      ],
      thresholds: {
        // Ratchet baseline measured on 2026-10-31. Raise these as coverage
        // improves; never lower them without explicit approval.
        statements: 55,
        branches: 64,
        functions: 59,
        lines: 55,
      },
    },
  },

  build: {
    target: 'esnext',
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,

    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/@xenova') || id.includes('node_modules/@onnxruntime')) {
            return 'neural-inference-runtime';
          }
          if (id.includes('node_modules/@aws-sdk') || id.includes('aws-amplify')) {
            return 'cloud-infrastructure-sdk';
          }
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'react-core-framework';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'viewport-graphic-assets';
          }
        },

        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          const fileNameString = assetInfo.name || '';
          // Hardcoded dot separator to fix Rollup missing extension bug
          if (fileNameString.endsWith('.wasm')) {
            return 'assets/wasm/[name]-[hash].[ext]';
          }
          if (fileNameString.endsWith('.css')) {
            return 'assets/css/[name]-[hash].[ext]';
          }
          return 'assets/[ext]/[name]-[hash].[ext]';
        },
      },
    },
  },

  optimizeDeps: {
    exclude: ['@onnxruntime/web'],
  },
}));
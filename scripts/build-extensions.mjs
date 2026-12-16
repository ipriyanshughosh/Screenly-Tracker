import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const sharedDir = path.join(distDir, 'shared');
const chromiumDir = path.join(distDir, 'chromium');
const firefoxDir = path.join(distDir, 'firefox');

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function runBuild() {
  await fs.rm(distDir, { recursive: true, force: true });

  console.log('1/4 Building Popup & Dashboard UI...');
  await build({
    configFile: false,
    root: rootDir,
    base: './',
    plugins: [react(), tailwindcss()],
    build: {
      outDir: sharedDir,
      emptyOutDir: true,
      rollupOptions: {
        input: {
          popup: path.resolve(rootDir, 'popup.html'),
          dashboard: path.resolve(rootDir, 'dashboard.html'),
        },
      },
    },
  });

  console.log('2/4 Building MV3 Background Tracker Worker...');
  await build({
    configFile: false,
    root: rootDir,
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      outDir: sharedDir,
      emptyOutDir: false,
      copyPublicDir: false,
      lib: {
        entry: path.resolve(rootDir, 'src/background/index.ts'),
        name: 'ScreenlyBackground',
        formats: ['iife'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  console.log('3/4 Building Shadow DOM Mindful Block Content Script...');
  await build({
    configFile: false,
    root: rootDir,
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      outDir: sharedDir,
      emptyOutDir: false,
      copyPublicDir: false,
      lib: {
        entry: path.resolve(rootDir, 'src/content/blockOverlay.ts'),
        name: 'ScreenlyContentOverlay',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  console.log('4/4 Packaging Chromium and Firefox MV3 bundles...');
  await copyDir(sharedDir, chromiumDir);
  await fs.copyFile(
    path.join(rootDir, 'manifests/manifest.chrome.json'),
    path.join(chromiumDir, 'manifest.json'),
  );

  await copyDir(sharedDir, firefoxDir);
  await fs.copyFile(
    path.join(rootDir, 'manifests/manifest.firefox.json'),
    path.join(firefoxDir, 'manifest.json'),
  );

  await fs.rm(sharedDir, { recursive: true, force: true });
  console.log('\nBuild complete:');
  console.log(`  - Chromium (Chrome / Edge / Brave): ${chromiumDir}`);
  console.log(`  - Firefox (Gecko MV3):              ${firefoxDir}`);
}

runBuild().catch((err) => {
  console.error(err);
  process.exit(1);
});

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild';
import { build as viteBuild } from 'vite';

const require = createRequire(import.meta.url);
const electronBinary = require('electron');

let electronProcess = null;
let isRestarting = false;
let isShuttingDown = false;
let restartTimer;
let readyCount = 0;

function startElectron() {
  const electronEnv = { ...process.env };
  delete electronEnv.ELECTRON_RUN_AS_NODE;
  const child = spawn(electronBinary, ['.', '--dev-reload'], {
    stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
    env: electronEnv,
  });
  electronProcess = child;
  child.on('exit', (code) => {
    if (electronProcess !== child) return;
    electronProcess = null;
    if (isRestarting) {
      isRestarting = false;
      startElectron();
      return;
    }
    if (!isShuttingDown) void shutdown(code ?? 0);
  });
}

function restartElectron() {
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    if (isShuttingDown) return;
    if (!electronProcess) {
      startElectron();
      return;
    }
    isRestarting = true;
    electronProcess.kill();
  }, 150);
}

function watchPlugin(name) {
  let initialized = false;
  return {
    name: `dev-watch-${name}`,
    setup(build) {
      build.onEnd((result) => {
        if (result.errors.length > 0) return;
        if (!initialized) {
          initialized = true;
          readyCount += 1;
          if (readyCount === 3) startElectron();
          return;
        }
        restartElectron();
      });
    },
  };
}

const mainContext = await esbuild.context({
  entryPoints: ['src/main/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['electron', 'node:sqlite'],
  outfile: 'dist/main/index.cjs',
  plugins: [watchPlugin('main')],
});

const pdfImportContext = await esbuild.context({
  entryPoints: ['src/main/features/cv/pdfImportWorker.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  external: ['pdfjs-dist', 'pdfjs-dist/*'],
  outfile: 'dist/main/pdfImportWorker.mjs',
  plugins: [watchPlugin('pdf-import')],
});

const preloadContext = await esbuild.context({
  entryPoints: ['src/preload/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['electron'],
  outfile: 'dist/main/preload.cjs',
  plugins: [watchPlugin('preload')],
});

const rendererWatcher = await viteBuild({
  build: { watch: {} },
});

let rendererInitialized = false;
if ('on' in rendererWatcher) {
  rendererWatcher.on('event', (event) => {
    if (event.code !== 'END') return;
    if (!rendererInitialized) {
      rendererInitialized = true;
      return;
    }
    if (electronProcess && !isRestarting && !isShuttingDown) {
      electronProcess.send('reload');
    }
  });
}

await mainContext.watch();
await preloadContext.watch();
await pdfImportContext.watch();

async function shutdown(code = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  clearTimeout(restartTimer);
  await Promise.allSettled([
    mainContext.dispose(),
    preloadContext.dispose(),
    pdfImportContext.dispose(),
    'close' in rendererWatcher ? rendererWatcher.close() : Promise.resolve(),
  ]);
  if (electronProcess) electronProcess.kill();
  process.exit(code);
}

process.on('SIGINT', () => { void shutdown(0); });
process.on('SIGTERM', () => { void shutdown(0); });

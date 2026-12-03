import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Recent Node.js releases enable the built-in Web Storage by default. Its `localStorage`
// global is `undefined` unless `--localstorage-file` is passed, and Vitest does not copy
// jsdom globals that already exist on the Node global, so `window.localStorage` would be
// undefined in jsdom tests. Disable the built-in so jsdom's storage is used instead.
// (The flag exists since Node 22.4; older lines do not expose the built-in at all.)
// `process` is not typed here (no @types/node), so it is read through globalThis.
const nodeMajorVersion = Number(
  (globalThis as unknown as { process: { versions: { node: string } } }).process.versions.node.split('.')[0]
);
const testExecArgv = nodeMajorVersion >= 23 ? ['--no-experimental-webstorage'] : [];

export default defineConfig({
  // GitHub Pages のプロジェクト配置（リポジトリ名サブパス）でも解決できるよう相対パスで出力する。
  base: './',
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        decisionConsoleLab: 'design_test/decision-console-lab.html',
        magiBootTest: 'design_test/magi-boot-test.html',
        nervLogoAnimeTest: 'design_test/nerv-logo-anime-test.html',
        biosStartTest: 'design_test/bios-start-test.html',
        evaWaveformTest: 'design_test/eva-waveform-test.html',
        decisionHomeAnimeOriginal: 'decision-home-anime-original.html'
      }
    }
  },
  test: {
    environment: 'node',
    execArgv: testExecArgv
  }
});

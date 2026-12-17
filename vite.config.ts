import { resolve } from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * 一份配置带三件事：
 * - `vite dev` / `vite build --mode demo`：从根目录的 index.html 起，构建 demo 站点
 * - `vite build`：库模式，把 src/index.ts 打成 ESM + CJS，react 外置
 * - `vitest run`：测试跑在 node 环境（场景测试自带桩 2D context，不需要 jsdom）
 */
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  /**
   * GitHub Pages 的项目站点挂在 `/<仓库名>/` 下，资源路径要跟着改，不然全是 404。
   * 由 CI 传 `DEMO_BASE`（仓库改名不用改这里），本地 `vite dev` 和库构建都走 `/`。
   */
  base: mode === 'demo' ? process.env.DEMO_BASE || '/' : '/',
  build:
    mode === 'demo'
      ? { outDir: 'dist-demo' }
      : {
          lib: {
            entry: resolve(__dirname, 'src/index.ts'),
            name: 'FestiveDecor',
            formats: ['es', 'cjs'],
            fileName: (format) => `festive-decor.${format === 'es' ? 'js' : 'cjs'}`,
          },
          rollupOptions: {
            external: ['react', 'react-dom', 'react/jsx-runtime'],
            output: {
              globals: {
                react: 'React',
                'react-dom': 'ReactDOM',
                'react/jsx-runtime': 'jsxRuntime',
              },
            },
          },
        },
  test: {
    // 场景测试自带桩 2D context，跑在 node 里就行。需要 DOM 的少数几个
    // 组件测试在文件头用 `@vitest-environment jsdom` 单独声明
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
}));

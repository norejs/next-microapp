import { build, preview } from 'vite'
import { compatibilityFixture } from './fixture.mjs'

const outDir = 'dist/compatibility-preview'
const port = Number(process.env.COMPATIBILITY_PORT ?? 4318)
await build({
  configFile: false,
  build: { outDir, rollupOptions: { input: 'experiments/compatibility/index.html' } },
  logLevel: 'error',
})
const server = await preview({
  configFile: false,
  plugins: [compatibilityFixture()],
  build: { outDir },
  preview: { host: '127.0.0.1', port, strictPort: true },
})
console.log(server.resolvedUrls.local[0] + 'experiments/compatibility/index.html')

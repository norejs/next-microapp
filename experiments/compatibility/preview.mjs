import { build, preview } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { compatibilityFixture } from './fixture.mjs'

const port = Number(process.env.COMPATIBILITY_PORT ?? 4327)
const outDir = 'dist/compatibility-preview-' + port
await build({
  configFile: false,
  plugins: [tailwindcss()],
  publicDir: 'experiments/compatibility/public',
  build: { outDir, rollupOptions: { input: 'experiments/compatibility/index.html' } },
  logLevel: 'error',
})
const server = await preview({
  configFile: false,
  plugins: [compatibilityFixture()],
  build: { outDir },
  preview: { host: '127.0.0.1', port, strictPort: true },
})
console.log('Minister Frame showcase: ' + server.resolvedUrls.local[0] + 'showcase')

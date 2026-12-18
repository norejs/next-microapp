import { pathToFileURL } from 'node:url'
import { build } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export function buildDemo(outDir = 'dist') {
  return build({
    configFile: false,
    plugins: [tailwindcss()],
    build: {
      outDir,
      emptyOutDir: outDir === 'dist',
      rollupOptions: {
        input: ['host.html', 'child.html', 'runtime.html', 'runtime-child.html'],
        onwarn(warning, warn) {
          // This demo has only browser entry points.
          if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('"use client"')) return
          warn(warning)
        },
      },
    },
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await buildDemo()
}

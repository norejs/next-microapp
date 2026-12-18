import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildDemo } from './build.mjs'
import { startDemo } from './serve.mjs'
import { verifyRendering } from './verify.mjs'
import { verifyRouting } from './verify-routing.mjs'
import { verifyRuntime } from './verify-runtime.mjs'
import { verifyRelease } from './verify-release.mjs'

const directory = await mkdtemp(join(tmpdir(), 'minister-iframe-'))
try {
  await buildDemo(directory)
  const demo = await startDemo({
    hostPort: 0,
    childPort: 0,
    directory: pathToFileURL(directory + sep),
  })
  try {
    await verifyRendering(demo.origin)
    await verifyRouting(demo.origin)
    await verifyRuntime(demo.origin)
  } finally {
    await demo.close()
  }
} finally {
  await rm(directory, { recursive: true, force: true })
}

await verifyRelease()

import { execFile as exec } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { verifyPackedConsumer } from './verify-packed.mjs'

const execFile = promisify(exec)
const root = fileURLToPath(new URL('../../', import.meta.url))
const dist = join(root, 'dist')
await mkdir(dist, { recursive: true })
const stage = await mkdtemp(join(dist, '.next-microapp-'))
try {
  const { stdout } = await execFile('npm', [
    'pack', '--json', '--ignore-scripts', '--pack-destination', stage, './packages/iframe-sdk',
  ], { cwd: root })
  const [artifact] = JSON.parse(stdout)
  const archive = join(stage, artifact.filename)
  await verifyPackedConsumer({ archive, browser: true })
  const digest = createHash('sha256').update(await readFile(archive)).digest('hex')
  const checksum = artifact.filename + '.sha256'
  await writeFile(join(stage, checksum), digest + '  ' + artifact.filename + '\n')
  await rename(archive, join(dist, artifact.filename))
  await rename(join(stage, checksum), join(dist, checksum))
  console.log('Verified release artifact:', join(dist, artifact.filename))
} finally {
  await rm(stage, { recursive: true, force: true })
}

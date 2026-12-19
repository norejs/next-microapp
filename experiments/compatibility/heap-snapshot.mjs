import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { PassThrough } from 'node:stream'

export async function writeHeapSnapshot(session, path) {
  const source = new PassThrough()
  const written = pipeline(source, createWriteStream(path))
  const append = ({ chunk }) => source.write(chunk)
  session.on('HeapProfiler.addHeapSnapshotChunk', append)
  const transfer = (async () => {
    try {
      await session.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false })
    } finally {
      session.off('HeapProfiler.addHeapSnapshotChunk', append)
      source.end()
    }
  })()
  await Promise.all([transfer, written])
}

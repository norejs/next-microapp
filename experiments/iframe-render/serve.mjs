import { once } from 'node:events'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { readRoute } from './routes.js'

export async function startDemo({ hostPort = 4311, childPort = 4312,
  directory = new URL('dist/', import.meta.url) } = {}) {
  const origin = server => 'http://127.0.0.1:' + server.address().port
  const host = createServer(handler('host'))
  const child = createServer(handler('child'))

  async function close() {
    await Promise.all([host, child].filter(server => server.listening).map(server =>
      new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    ))
  }

  function handler(role) {
    return async (request, response) => {
      const url = new URL(request.url, 'http://localhost')
      const isHost = role === 'host'
      const shell = isHost && (['/', '/overview'].includes(url.pathname) || readRoute(url, 'apps'))
      const frame = readRoute(url, 'frame')
      const workspace = frame?.mode === (isHost ? 'portal' : 'message')
      if (url.pathname === '/runtime/plain') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<p>Plain application</p>')
        return
      }
      const file = isHost && url.pathname === '/runtime' ? 'runtime.html'
        : url.pathname === '/runtime/child' ? 'runtime-child.html' : shell ? 'host.html' : workspace ? 'child.html'
        : /^\/assets\/[\w-]+\.js$/.test(url.pathname) ? url.pathname.slice(1) : null
      if (!file) {
        response.writeHead(404).end()
        return
      }

      try {
        const html = file.endsWith('.html')
        const content = await readFile(new URL(file, directory))
        const body = html ? content.toString().replace('<!--minister-origins-->',
          '<meta name="minister-host-origin" content="' + origin(host) + '">' +
          '<meta name="minister-child-origin" content="' + origin(child) + '">') : content
        response.writeHead(200, {
          'Content-Type': html ? 'text/html; charset=utf-8' : 'text/javascript',
        }).end(body)
      } catch (error) {
        response.writeHead(error.code === 'ENOENT' ? 404 : 500).end()
      }
    }
  }

  try {
    await once(host.listen(hostPort, '127.0.0.1'), 'listening')
    await once(child.listen(childPort, '127.0.0.1'), 'listening')
    return { origin: origin(host), close }
  } catch (error) {
    await close()
    throw error
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const demo = await startDemo()
  console.log('Listening on ' + demo.origin)
}

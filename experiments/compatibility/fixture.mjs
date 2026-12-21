import { previousShowcasePath } from './showcase-paths.mjs'

const productLines = [
  { name: 'Transit Backpack · Slate', category: 'Bags', price: 94, thumbnail: './transit-backpack.png' },
  { name: 'Ridge Bottle · Ochre', category: 'Drinkware', price: 32, thumbnail: './ridge-bottle.png' },
  { name: 'Field Notebook', category: 'Stationery', price: 16 },
  { name: 'Daytrip Pouch', category: 'Bags', price: 38 },
  { name: 'Studio Headphones', category: 'Electronics', price: 129 },
  { name: 'Cove Travel Mug', category: 'Drinkware', price: 28 },
]
const editions = ['', ' · Classic', ' · Travel', ' · Plus', ' · Limited', ' · Compact']

export function compatibilityFixture() {
  const products = Array.from({ length: 32 }, (_, index) => {
    const product = productLines[index % productLines.length]
    return {
      ...product,
      name: product.name + editions[Math.floor(index / productLines.length)],
      thumbnail: product.thumbnail ?? './product-placeholder.png',
      id: index + 1,
      sku: 'FG-' + (1001 + index),
      stock: index % 5 === 1 ? 0 : index * 7 % 63 + 12,
      status: index % 2 ? 'draft' : 'active',
      metadata: '',
    }
  })
  return {
    name: 'compatibility-fixture',
    configurePreviewServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const url = new URL(request.url, 'http://localhost')
        const destination = url.pathname === '/experiments/compatibility/index.html' && url.searchParams.has('tasksFor')
          ? '/frame/tasks' : previousShowcasePath(url.pathname)
        if (destination) return response.writeHead(302, { Location: destination + url.search }).end()
        if (url.pathname === '/frame/micro/native/redirect') {
          return response.writeHead(302, { Location: '/frame/micro/native/products' }).end()
        }
        if (/^\/(?:showcase|frame\/(?:micro|showcase|tasks))(?:\/|$)/.test(url.pathname)) {
          request.url = '/experiments/compatibility/index.html' + url.search
          return next()
        }
        if (/^\/frame\/(?:catalog\/[^/]+|native\/catalog)(?:\/.*)?$/.test(url.pathname)) {
          request.url = '/experiments/compatibility/index.html' + url.search
          return next()
        }
        if (!/^\/api\/catalog(?:\/\d+)?$/.test(url.pathname)) return next()
        const send = (code, data) => response.writeHead(code, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        }).end(JSON.stringify(data))
        const id = Number(url.pathname.split('/')[3])
        const product = products.find(item => item.id === id)
        if (request.method === 'GET' && !id) {
          const page = Number(url.searchParams.get('page')) || 1
          const size = Number(url.searchParams.get('perPage')) || 10
          const query = url.searchParams.get('q')?.toLowerCase() ?? ''
          const field = url.searchParams.get('field') ?? 'id'
          const direction = url.searchParams.get('order') === 'DESC' ? -1 : 1
          const filtered = products.filter(item => item.name.toLowerCase().includes(query))
          filtered.sort((a, b) => direction * String(a[field]).localeCompare(String(b[field]), undefined, { numeric: true }))
          return send(200, { data: filtered.slice((page - 1) * size, page * size), total: filtered.length })
        }
        if (!product) return send(404, { message: 'Product not found' })
        if (request.method === 'GET') return send(200, { data: product })
        if (request.headers['sec-fetch-site'] === 'cross-site') return send(403, { message: 'Origin denied' })
        if (request.method === 'DELETE') {
          products.splice(products.indexOf(product), 1)
          return send(200, { data: product })
        }
        if (request.method !== 'PUT') return send(405, { message: 'Method unsupported' })
        try {
          let body = ''
          for await (const chunk of request) {
            body += chunk
            if (body.length > 8192) return send(413, { message: 'Body too large' })
          }
          const { name, status, metadata } = JSON.parse(body)
          if (typeof name !== 'string' || !name.trim() || !['draft', 'active'].includes(status)
            || typeof metadata !== 'string') return send(400, { message: 'Invalid product' })
          Object.assign(product, { name, status, metadata })
          return send(200, { data: product })
        } catch {
          return send(400, { message: 'Invalid JSON' })
        }
      })
    },
  }
}

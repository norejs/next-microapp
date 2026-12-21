import React from 'react'
import { createRoot } from 'react-dom/client'
import { connectMinister } from '@norejs/next-microapp'
import { catalogBase, nativeCheckBase, runtimeCheckBase } from './showcase-paths.mjs'

const childEntry = '/frame/catalog'
const params = new URLSearchParams(location.search)
const root = createRoot(document.getElementById('root'))
if (location.pathname.startsWith('/frame/showcase/')) {
  const { ShowcaseFrame } = await import('./showcase-frame.jsx')
  root.render(<ShowcaseFrame />)
} else if (location.pathname.startsWith('/frame/micro/') || location.pathname.startsWith(runtimeCheckBase + '/')) {
  const { MicroAppFixture } = await import('./micro-app.jsx')
  root.render(<React.StrictMode><MicroAppFixture /></React.StrictMode>)
} else if (location.pathname.startsWith('/frame/native/catalog') || location.pathname.startsWith(nativeCheckBase + '/')) {
  const { NativeCatalogApp, NativeWorkspace } = await import('./native-catalog.jsx')
  root.render(location.pathname.startsWith('/frame/') ? <NativeCatalogApp /> : <NativeWorkspace />)
} else if (params.has('tasksFor') && window.parent !== window) {
  const client = connectMinister({ hostOrigin: params.get('tasksFor'), appVersion: 'tasks-demo' })
  const { default: Tasks } = await import('./tasks.jsx')
  root.render(<Tasks client={client} />)
} else if (location.pathname.startsWith(childEntry + '/')) {
  const [, , , encodedHost, mode] = location.pathname.split('/')
  const hostOrigin = atob(encodedHost.replaceAll('-', '+').replaceAll('_', '/'))
  const client = connectMinister({
    hostOrigin,
    appVersion: 'catalog-demo',
    urls: { hostBase: catalogBase, assetBase: '/media/catalog/', apiBase: '/api/' },
  })
  const { default: Catalog } = await import('./catalog.jsx')
  const renderInHost = hostOrigin === location.origin && mode === 'workspace'
  const documentBase = childEntry + '/' + encodedHost + (renderInHost ? '/workspace' : '')
  root.render(<Catalog client={client} renderInHost={renderInHost} documentBase={documentBase} />)
} else {
  const { Showcase } = await import('./showcase.jsx')
  root.render(<Showcase />)
}

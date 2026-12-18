import React from 'react'
import { createRoot } from 'react-dom/client'
import { MinisterApp } from '@norejs/next-microapp/react'
function Host() {
  const [choice, select] = React.useState('catalog')
  const url = choice === 'catalog' ? location.origin + location.pathname + '?child=1'
    : 'https://todomvc.com/examples/react/dist/'
  return <><header><h1>Compatibility workspace</h1></header>
    <div style={{ display: 'grid', gridTemplateColumns: '12rem 1fr' }}>
      <nav><button onClick={() => select('catalog')}>Catalog</button>
        <button onClick={() => select('todo')}>React TodoMVC</button>
        <button onClick={() => select('home')}>Overview</button></nav>
      <main>{choice === 'home' ? <h2>Overview</h2> :
        <MinisterApp key={choice} appId={choice} mode="plain" title="Workspace" url={url} height={760} />}</main>
    </div></>
}
const root = createRoot(document.getElementById('root'))
if (new URLSearchParams(location.search).has('child')) {
  const { default: Catalog } = await import('./catalog.jsx')
  root.render(<Catalog />)
} else {
  root.render(<Host />)
}

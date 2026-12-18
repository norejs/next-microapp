import React, { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MinisterApp, MinisterOutlet, MinisterProvider } from '@norejs/next-microapp/react'

const childOrigin = document.querySelector('meta[name="minister-child-origin"]').content
const runner = new URLSearchParams(location.search).get('case')

function Host() {
  const [locale, setLocale] = useState('en')
  const [showA, setShowA] = useState(true)
  const [started, setStarted] = useState(false)
  const [outlet, setOutlet] = useState(true)
  const [abortCount, setAbortCount] = useState(0)

  function wait(_input, { signal }) {
    return new Promise(resolve => {
      signal.addEventListener('abort', () => {
        setAbortCount(count => count + 1)
        resolve(null)
      }, { once: true })
    })
  }

  function app(id, url, portal = false) {
    return <MinisterApp title={id} instanceId={id} url={url} portal={portal} timeout={5000}
      sharedState={id === 'A' && locale === 'en' ? { locale, restricted: 'A-only' } : { locale }}
      capabilities={{ echo: value => id + ':' + value, wait }} />
  }

  return <MinisterProvider>
    <button onClick={() => setLocale('zh')}>Update locale</button>
    <button onClick={() => setShowA(false)}>Remove A</button>
    <span>Aborted {abortCount}</span>
    {runner === 'portal' && <button onClick={() => setOutlet(value => !value)}>Toggle outlet</button>}
    {outlet && <MinisterOutlet name="overlay" css="p { color: rgb(0, 120, 80); }" />}
    {runner === 'recovery' ? <>
      <button onClick={() => setStarted(true)}>Enable SDK</button>
      <MinisterApp mode="plain" title="Plain" url={childOrigin + '/runtime/plain'}
        renderStatus={status => <span>Plain {status.phase}</span>} />
      <MinisterApp title="Recovery" timeout={1200}
        url={childOrigin + '/runtime/child' + (started ? '' : '?skip=1')} />
    </> : runner === 'portal' ? <>
      {showA && app('A', '/runtime/child?attach=portal-A', true)}
      {app('B', '/runtime/child?attach=portal-B', true)}
    </> : <>
      {showA && app('A', childOrigin + '/runtime/child')}
      {app('B', childOrigin + '/runtime/child')}
    </>}
  </MinisterProvider>
}

createRoot(document.getElementById('app')).render(<StrictMode><Host /></StrictMode>)

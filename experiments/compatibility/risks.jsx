import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, useLocation, useNavigate } from 'react-router'
import { connectMinister } from '@norejs/next-microapp'
import { MinisterApp, useMinisterState } from '@norejs/next-microapp/react'
import { createPathnameController } from '@norejs/next-microapp/router'

const params = new URLSearchParams(location.search)
const root = createRoot(document.getElementById('root'))

function Child({ client }) {
  const snapshot = useMinisterState(client)
  const [overlay, show] = useState(false)
  const [reply, setReply] = useState('')
  useEffect(() => client.on('host.ping', value => client.emit('child.pong', value)), [client])
  return <>
    <output aria-label="Connected route">{snapshot.route}</output>
    <label>Draft <input /></label>
    <button onClick={() => client.navigate('/detail?tab=stock#notes')}>Child detail</button>
    <button onClick={() => show(true)}>Child overlay</button>
    <button onClick={async () => setReply(await client.invoke('host.overlay'))}>Host overlay</button>
    <output aria-label="Overlay result">{reply}</output>
    {overlay && <div role="dialog" aria-label="Child overlay"
      style={{ position: 'fixed', inset: 0, zIndex: 2147483647, background: '#fbc' }}>Child document</div>}
  </>
}

function Host() {
  const [mode, setMode] = useState('primary')
  const [overlay, setOverlay] = useState(false)
  const [reply, setReply] = useState('')
  const [client, setClient] = useState(null)
  const ping = useRef(0)
  const location = useLocation()
  const navigate = useNavigate()
  const child = new URL('/experiments/compatibility/risks.html', sessionStorage.getItem('minister-risk-child'))
  child.searchParams.set('parent', window.location.origin)

  function frame(id) {
    return <MinisterApp appId={id} title={id} url={child.href} height={180}
      path={id === 'Primary' ? location.pathname + location.search + location.hash : '/secondary'}
      onClient={id === 'Primary' ? setClient : undefined}
      onNavigate={id === 'Primary' && mode === 'primary' ? (path, { action, delta }) => {
        if (action === 'go') return void navigate(delta)
        navigate(path, { replace: action === 'replace', state: { owner: 'host', route: path } })
      } : undefined}
      events={{ 'child.pong': value => setReply(id + ': ' + value) }}
      capabilities={{ 'host.overlay': () => { setOverlay(true); return 'shown' } }} />
  }

  return <>
    <button onClick={() => navigate('/list', { state: { owner: 'host', route: '/list' } })}>Host list</button>
    <button onClick={() => setMode('primary')}>Primary tab</button>
    <button onClick={() => setMode('secondary')}>Secondary tab</button>
    <button onClick={() => setMode('closed')}>Close workspaces</button>
    <button onClick={() => client?.emit('host.ping', ++ping.current)}>Ping primary</button>
    <output aria-label="Host route">{location.pathname + location.search + location.hash}</output>
    <output aria-label="Host state">{JSON.stringify(location.state)}</output>
    <output aria-label="Ping result">{reply}</output>
    <div className="workspace" hidden={mode !== 'primary'}>{mode !== 'closed' && frame('Primary')}</div>
    <div className="workspace" hidden={mode !== 'secondary'}>{mode !== 'closed' && frame('Secondary')}</div>
    <button id="outside">Outside the iframe</button>
    {overlay && <div role="dialog" aria-label="Host overlay"
      style={{ position: 'fixed', inset: 0, zIndex: 1, background: '#ddd' }}>
      <button onClick={() => setOverlay(false)}>Close overlay</button>
    </div>}
  </>
}

if (params.has('parent')) {
  const client = connectMinister({ hostOrigin: params.get('parent'), appVersion: 'risk-fixture' })
  root.render(<Child client={client} />)
} else {
  if (params.has('child')) sessionStorage.setItem('minister-risk-child', params.get('child'))
  if (params.has('rawHistory')) {
    history.replaceState({ owner: 'host' }, '', '/list')
    const controller = createPathnameController()
    controller.navigate('/detail', { replace: true })
    root.render(<output aria-label="Raw history state">{JSON.stringify(history.state)}</output>)
  } else {
    root.render(<BrowserRouter><Host /></BrowserRouter>)
  }
}

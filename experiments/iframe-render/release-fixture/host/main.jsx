import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MinisterApp, MinisterProvider } from '@norejs/next-microapp/react'

async function readRegistry() {
  const response = await fetch('/registry')
  if (response.status === 401) throw new Error('Sign in required')
  if (!response.ok) throw new Error('Registry request failed')
  return response.json()
}

function Fixture() {
  const [entry, setEntry] = useState(null)
  const [instances, setInstances] = useState(['existing'])
  const [error, setError] = useState(null)

  async function refreshRegistry() {
    try {
      setEntry(await readRegistry())
      setError(null)
    } catch (failure) {
      setEntry(null)
      setError(failure.message)
    }
  }

  async function signIn(role) {
    const response = await fetch('/fixture/session?role=' + role, { method: 'POST' })
    if (response.ok) await refreshRegistry()
  }

  useEffect(() => { void refreshRegistry() }, [])

  return (
    <MinisterProvider>
      <p data-testid="host-build">fixed-host-build</p>
      <p data-testid="entry-version">{entry?.version}</p>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={() => signIn('viewer')}>Sign in as viewer</button>
      <button type="button" onClick={() => signIn('editor')}>Sign in as editor</button>
      <button type="button" onClick={refreshRegistry}>Refresh registry</button>
      <button type="button" onClick={() => setInstances(items => [...items, 'mount-' + items.length])}>
        Mount current release
      </button>
      {entry && instances.map(instance => (
        <section key={instance} aria-label={instance}>
          <MinisterApp
            appId="fixture-catalog"
            instanceId={instance}
            mode="connected"
            url={entry.url}
            title={instance}
            timeout={2000}
            sharedState={{ role: entry.role }}
            capabilities={{ "session.check": async () => (await readRegistry()).role }}
            renderStatus={(status, retry) => {
              const { phase } = status
              return <div>
                <p data-testid={instance + '-phase'}>{phase}</p>
                {phase === 'failed' && <button type="button" onClick={retry}>Retry {instance}</button>}
              </div>
            }}
          />
        </section>
      ))}
    </MinisterProvider>
  )
}

createRoot(document.querySelector('#root')).render(<Fixture />)

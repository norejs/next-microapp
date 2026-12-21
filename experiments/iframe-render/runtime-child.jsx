import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { connectMFrame } from '@norejs/mframe'
import { MFrameWrap, useMFrameState } from '@norejs/mframe/react'

const params = new URLSearchParams(location.search)
const hostOrigin = document.querySelector('meta[name="minister-host-origin"]').content

function Child({ client }) {
  const snapshot = useMFrameState(client)
  const [response, setResponse] = useState('')
  const [opened, setOpened] = useState(false)
  const attach = params.get('attach')

  async function call(name, timeout) {
    try {
      setResponse(await client.invoke(name, 'reply', { timeout }))
    } catch (error) {
      setResponse(error.code)
    }
  }

  return <>
    <output>{snapshot.status} {snapshot.state.locale ?? '-'} {snapshot.state.restricted ?? '-'}</output>
    <button onClick={() => call('echo')}>Echo</button>
    <button onClick={() => call('wait', 120)}>Time out</button>
    <span role="status">{response}</span>
    {attach && <button onClick={() => setOpened(true)}>Open {attach}</button>}
    {opened && <MFrameWrap outlet="overlay" fallback={<p>Waiting for outlet</p>}><p>{attach}</p></MFrameWrap>}
  </>
}

function App() {
  const [client, setClient] = useState(null)
  useEffect(() => {
    const connection = connectMFrame({ hostOrigin })
    setClient(connection)
    return connection.dispose
  }, [])
  return client && <Child client={client} />
}

if (!params.has('skip')) createRoot(document.getElementById('app')).render(<App />)

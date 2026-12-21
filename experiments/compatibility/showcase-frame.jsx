import React, { useId, useLayoutEffect, useRef, useState } from 'react'
import {
  MinisterChildProvider, MinisterWrap, useMinisterActions, useMinisterSharedState,
} from '@norejs/next-microapp/react'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import './showcase.css'

function InventoryPage({ detail }) {
  return <main className="mf-frame">
    <Badge variant="secondary">Inventory</Badge>
    <h1>{detail ? 'Field notebook' : 'Inventory catalog'}</h1>
    {detail
      ? <><p>SKU-002 · 24 in stock</p><a href="/frame/showcase/embed/">Back to inventory</a></>
      : <><p>Browse a page served by the child application.</p><a href="./item">Open inventory item</a></>}
  </main>
}

function InventoryBridge() {
  const { locale, theme } = useMinisterSharedState()
  const { emit, invoke } = useMinisterActions()
  const [workspace, setWorkspace] = useState('')
  const chinese = locale === 'zh-CN'

  return <main className={'mf-frame' + (theme === 'dark' ? ' dark mf-frame-dark' : '')}>
    <Badge variant="secondary">{String(locale ?? 'en')} · {String(theme ?? 'light')}</Badge>
    <h1>{chinese ? '商品库存' : 'Inventory'}</h1>
    <p>{chinese ? '野外笔记本 · SKU-002' : 'Field notebook · SKU-002'}</p>
    <div className="mf-controls mf-frame-controls">
      <Button size="sm" type="button" onClick={() => emit('saved', { id: 'SKU-002' })}>Save item</Button>
      <Button variant="outline" size="sm" type="button" onClick={async () => {
        try {
          setWorkspace(String(await invoke('workspace.name')))
        } catch (error) {
          setWorkspace(error.code ?? error.message)
        }
      }}>Read workspace name</Button>
    </div>
    {workspace && <output aria-label="Workspace name">{workspace}</output>}
  </main>
}

function InventoryRows() {
  const root = useRef(null)
  const [rows, setRows] = useState(1)

  return <MinisterChildProvider contentRef={root}>
    <main className="mf-frame" ref={root}>
      <h1>Stock movements</h1>
      <div className="mf-controls mf-frame-controls">
        <Button variant="outline" size="sm" type="button" onClick={() => setRows(rows + 1)}>Add row</Button>
        <Button variant="outline" size="sm" type="button" disabled={rows === 1} onClick={() => setRows(rows - 1)}>Remove row</Button>
      </div>
      <ul className="mf-rows">
        {Array.from({ length: rows }, (_, index) => <li key={index}>
          <span>Field notebook</span>
          <span>+{index + 1} units</span>
        </li>)}
      </ul>
    </main>
  </MinisterChildProvider>
}

const dialogStyles = `
  .mf-approval-dialog {
    width: min(410px, calc(100vw - 72px));
    padding: 28px;
    border: 1px solid #dce3ee;
    border-radius: 18px;
    box-shadow: 0 24px 80px #111b4166;
    color: #111827;
    background: #ffffff;
    font: 15px/1.5 system-ui, sans-serif;
  }
  .mf-approval-dialog[data-presentation="drawer"] {
    inset: 0 0 0 auto;
    width: min(410px, 100vw);
    max-width: 100vw;
    height: 100%;
    max-height: 100%;
    box-sizing: border-box;
    margin: 0;
    border-radius: 0;
    overflow: auto;
  }
  .mf-approval-dialog::backdrop { background: #182746a0; }
  .mf-approval-dialog h2 { margin: 0 0 8px; font-size: 24px; letter-spacing: -.03em; }
  .mf-approval-dialog p { color: #4b576b; }
  .mf-approval-dialog label { display: grid; gap: 6px; font-weight: 600; }
  .mf-approval-dialog :is(select, button) {
    border: 1px solid #dce3ee;
    border-radius: 8px;
    background: #ffffff;
    color: inherit;
    padding: 8px 12px;
    font: inherit;
  }
  .mf-approval-dialog button { cursor: pointer; }
  .mf-approval-dialog button[type="submit"] { color: #fff; background: #3432a0; border-color: #3432a0; }
  .mf-approval-dialog footer { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; margin-top: 22px; }
  .mf-approval-dialog :focus-visible { outline: 2px solid #3432a0; outline-offset: 3px; }
`

function ApprovalDialog({ mode, onClose }) {
  const dialog = useRef(null)
  const title = useId()
  const description = useId()
  const [reason, setReason] = useState('Inventory check')
  useLayoutEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => { if (node.open) node.close() }
  }, [])

  return <>
    <style>{dialogStyles}</style>
    <dialog ref={dialog} className="mf-approval-dialog" data-presentation={mode === 'drawer' ? 'drawer' : 'dialog'}
      aria-labelledby={title} aria-describedby={description} onCancel={event => {
      event.preventDefault()
      onClose()
    }}>
      <form onSubmit={event => {
        event.preventDefault()
        onClose(reason)
      }}>
        <h2 id={title}>Approve stock change</h2>
        <p id={description}>{mode === 'frame'
          ? 'The backdrop covers the iframe.'
          : 'The backdrop covers the host page. The child still owns this form.'}</p>
        <label>Reason <select autoFocus value={reason} onChange={event => setReason(event.target.value)}>
          <option>Inventory check</option><option>Supplier delivery</option>
        </select></label>
        <footer>
          <button type="button" onClick={() => onClose()}>Cancel</button>
          <button type="submit">Approve</button>
        </footer>
      </form>
    </dialog>
  </>
}

function StockApproval() {
  const [mode, setMode] = useState(null)
  const trigger = useRef(null)
  const { emit } = useMinisterActions()

  function open(event, next) {
    trigger.current = event.currentTarget
    setMode(next)
  }

  function close(reason) {
    if (reason) emit('approved', reason)
    setMode(null)
    requestAnimationFrame(() => trigger.current?.focus())
  }

  const dialog = mode && <ApprovalDialog mode={mode} onClose={close} />

  return <main className="mf-frame">
    <Badge variant="secondary">Stock adjustment</Badge>
    <h1>Field notebook</h1>
    <p>Review the same stock adjustment in an iframe dialog, a host dialog, or a host drawer.</p>
    <div className="mf-controls mf-frame-controls">
      <Button size="sm" type="button" variant="outline" onClick={event => open(event, 'frame')}>Open iframe dialog</Button>
      <Button size="sm" type="button" onClick={event => open(event, 'host')}>Open host dialog</Button>
      <Button size="sm" type="button" variant="outline" onClick={event => open(event, 'drawer')}>Open host drawer</Button>
    </div>
    {mode === 'frame' ? dialog : mode && <MinisterWrap outlet="overlay"
      fallback={<p role="status">Waiting for the host overlay container</p>}>
      {dialog}
    </MinisterWrap>}
  </main>
}

function RetryFrame() {
  const key = new URLSearchParams(location.search).get('key')
  const ready = key?.startsWith('minister-showcase:') && sessionStorage.getItem(key) === 'ready'
  if (!ready) return <main className="mf-frame">
    <h1>Child unavailable</h1>
    <p>The demo child skipped the connection handshake.</p>
  </main>
  return <MinisterChildProvider>
    <main className="mf-frame">
      <h1>Connection restored</h1>
      <p>The child completed a fresh handshake.</p>
    </main>
  </MinisterChildProvider>
}

export function ShowcaseFrame() {
  const [, , , example, detail] = location.pathname.split('/')
  switch (example) {
    case 'bridge': return <MinisterChildProvider><InventoryBridge /></MinisterChildProvider>
    case 'height': return <InventoryRows />
    case 'overlay': return <MinisterChildProvider><StockApproval /></MinisterChildProvider>
    case 'retry': return <RetryFrame />
    default: return <InventoryPage detail={detail === 'item'} />
  }
}

import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router'
import { connectMinister } from '@norejs/next-microapp'
import { MinisterWrap, useMinisterState } from '@norejs/next-microapp/react'
import { MinisterRouter } from '@norejs/next-microapp/router'
import { Picker, pickerCSS } from './picker.jsx'
import { detailPath, hostPath, listPath, readRoute } from './routes.js'

const initial = readRoute(location, 'frame') ?? { mode: 'message', path: listPath }
const portalMode = initial.mode === 'portal' && window.parent !== window
const hostOrigin = document.querySelector('meta[name="minister-host-origin"]').content
const app = document.getElementById('app')

function Child() {
  const [route, setRoute] = useState({ path: initial.path })
  const [client, setClient] = useState(null)

  useEffect(() => {
    const minister = connectMinister({
      hostOrigin,
      onRoute(path, metadata) {
        setRoute({ path, ...metadata })
      },
    })
    minister.observeHeight(app)
    setClient(minister)
    return minister.dispose
  }, [])

  if (!client) return null

  return <MinisterRouter client={client} route={route} documentBase={'/frame/' + initial.mode}
    permalink={path => hostOrigin + hostPath({ mode: initial.mode, path })}>
    <Workspace client={client} />
  </MinisterRouter>
}

function Workspace({ client }) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [value, setValue] = useState('未选择')
  const [reply, setReply] = useState('')
  const trigger = useRef(null)
  const navigate = useNavigate()
  const location = useLocation()
  const path = location.pathname + location.search + location.hash
  const shared = useMinisterState(client)

  useEffect(() => client.on('demo.pong', setReply), [client])
  useEffect(() => {
    setOpen(false)
    setExpanded(false)
  }, [path])

  function complete(selection) {
    setOpen(false)
    if (selection != null) setValue(selection)
    requestAnimationFrame(() => trigger.current?.focus())
  }

  async function show() {
    if (portalMode || !client.embedded) {
      setOpen(true)
      return
    }
    try {
      complete(await client.invoke('metadata.pick', { selected: value }))
    } catch (error) {
      if (error.name !== 'AbortError' && error.code !== 'ABORTED') setReply(error.message)
    }
  }

  if (client.embedded && shared.status !== 'ready') return <p>连接宿主中…</p>
  return <>
    {!client.embedded && <style>{pickerCSS}</style>}
    <Routes>
      <Route path="/items" element={<h2>商品列表</h2>} />
      <Route path="/items/latest" element={<Navigate to={detailPath} replace />} />
      <Route path="/items/:id" element={<Detail />} />
    </Routes>
    <p>子路由 <code>{path}</code></p>
    <p>{location.pathname === listPath
      ? <Link to={detailPath}>打开商品详情</Link>
      : <Link to={listPath}>返回商品列表</Link>}</p>
    <p>当前选项 <output>{value}</output></p>
    <p>共享语言 <span id="shared-locale">{shared.state.locale ?? '本地模式'}</span></p>
    <button ref={trigger} onClick={show}>打开选择器</button>
    {' '}<button onClick={() => setExpanded(!expanded)}>{expanded ? '收起记录' : '展开记录'}</button>
    {' '}<button onClick={() => client.emit('demo.ping', '宿主已回应')}>测试通信</button>
    {' '}<button onClick={() => navigate('/items/latest')}>打开最新商品</button>
    {' '}<button onClick={() => navigate(listPath, { replace: true })}>替换为列表</button>
    {' '}<button onClick={() => navigate(-1)}>返回上一步</button>
    <span role="status">{reply}</span>
    {expanded && <div>{Array.from({ length: 12 }, (_, index) =>
      <p className="record" key={index}>元数据记录 {index + 1}</p>)}</div>}
    {open && (portalMode
      ? <MinisterWrap outlet="overlay">
        {container => <Picker onResult={complete} container={container} initialValue={value} />}
      </MinisterWrap>
      : <Picker container={app} onResult={complete} initialValue={value} />)}
  </>
}

function Detail() {
  const { id } = useParams()
  const { search, hash } = useLocation()
  return <>
    <h2>商品详情 · {id}</h2>
    <p id="details">标签 {new URLSearchParams(search).getAll('tag').join('、')}　锚点 {hash}</p>
  </>
}

createRoot(app).render(<Child />)

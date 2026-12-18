import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { MinisterApp, MinisterOutlet, MinisterProvider } from '@norejs/next-microapp/react'
import { createPathnameController } from '@norejs/next-microapp/router'
import { Picker, pickerCSS } from './picker.jsx'
import { childPath, hostPath, listPath } from './routes.js'

const childOrigin = document.querySelector('meta[name="minister-child-origin"]').content

const routing = createPathnameController()
const delegates = {
  message: routing.delegate({ base: '/apps/message', fallback: listPath, entry: '/', allows: childPath }),
  portal: routing.delegate({ base: '/apps/portal', fallback: listPath, allows: childPath }),
}

function currentRoute(snapshot) {
  for (const mode of ['message', 'portal']) {
    const path = delegates[mode].childPath(snapshot)
    if (childPath(path)) return { mode, path }
  }
  return { mode: 'home' }
}

function Host() {
  const snapshot = useSyncExternalStore(routing.subscribe, routing.getSnapshot)
  const route = currentRoute(snapshot)
  const [locale, setLocale] = useState('zh-CN')
  const [picker, setPicker] = useState(null)
  const [height, setHeight] = useState(235)
  const [overlay, setOverlay] = useState(null)
  const [notice, setNotice] = useState('')
  const pendingPicker = useRef(null)
  const { mode } = route

  function openPicker(input, { signal }) {
    return new Promise(resolve => {
      pendingPicker.current?.(null)
      function finish(value) {
        signal.removeEventListener('abort', abort)
        pendingPicker.current = null
        setPicker(null)
        resolve(value)
      }
      function abort() {
        finish(null)
        setNotice('已取消待处理的选择器调用')
      }
      pendingPicker.current = finish
      signal.addEventListener('abort', abort, { once: true })
      setPicker({ input, finish })
      setNotice('')
    })
  }

  // The demo dismisses a picker when the user changes routes inside the same app.
  const previous = useRef(route)
  useEffect(() => {
    if (previous.current.mode === route.mode && previous.current.path !== route.path) {
      pendingPicker.current?.(null)
    }
    previous.current = route
  }, [route.mode, route.path])

  function chooseMode(next) {
    if (mode === next) return
    setHeight(235)
    routing.navigate(hostPath({ mode: next, path: next === 'home' ? undefined : listPath }))
  }

  return <MinisterProvider>
    <header><strong>Minister</strong>　iframe 渲染实验</header>
    <nav aria-label="渲染方式">
      <button aria-pressed={mode === 'message'} onClick={() => chooseMode('message')}>跨源消息</button>
      <button aria-pressed={mode === 'portal'} onClick={() => chooseMode('portal')}>同源 Portal</button>
      <button aria-pressed={mode === 'home'} onClick={() => chooseMode('home')}>宿主概览</button>
      <button onClick={() => setLocale(value => value === 'zh-CN' ? 'en-US' : 'zh-CN')}>切换共享语言</button>
    </nav>
    <main>
      <h1>{{ message: '宿主渲染选择器', portal: '子应用渲染选择器', home: '宿主概览' }[mode]}</h1>
      <p>{{ message: '跨源 iframe 发送请求，宿主渲染弹窗并返回选项。',
        portal: '同源 iframe 内的 React 管理弹窗，界面挂到宿主的 Shadow Root。',
        home: '可以通过侧栏切换子应用。' }[mode]}</p>
      {mode !== 'home' && <>
        <p aria-live="polite">工作区高度 <output>{height}</output> px</p>
        <MinisterApp key={mode} title="选择器子应用" portal={mode === 'portal'}
          url={(mode === 'message' ? childOrigin : location.origin) + '/frame/' + mode + route.path}
          path={route.path} routeEpoch={snapshot.epoch} height="auto" onHeight={setHeight}
          onNavigate={delegates[mode].onNavigate}
          sharedState={{ locale }}
          capabilities={{ 'metadata.pick': openPicker }}
          events={{ 'demo.ping': (value, { emit }) => emit('demo.pong', value) }} />
      </>}
      {notice && <p role="status">{notice}</p>}
    </main>
    <MinisterOutlet name="overlay" css={pickerCSS} onContainer={setOverlay} />
    {picker && overlay && <Picker container={overlay} initialValue={picker.input?.selected}
      onResult={picker.finish} />}
  </MinisterProvider>
}

createRoot(document.getElementById('app')).render(<Host />)

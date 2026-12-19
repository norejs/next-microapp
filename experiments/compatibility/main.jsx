import React from 'react'
import { createRoot } from 'react-dom/client'
import {
  Box, Button, Chip, CssBaseline, Dialog, DialogActions, DialogTitle, Drawer, List, ListItemButton, ListItemText,
  Paper, Stack, ThemeProvider, Typography, createTheme,
} from '@mui/material'
import { connectMinister } from '@norejs/next-microapp'
import { MinisterApp, MinisterOutlet, MinisterProvider } from '@norejs/next-microapp/react'
import { createPathnameController } from '@norejs/next-microapp/router'

const pages = [
  { id: 'home', label: 'Overview', description: 'Choose an application to open in the workspace.' },
  { id: 'catalog', label: 'Catalog', description: 'Manage products and update their availability.' },
  { id: 'tasks', label: 'Tasks', description: 'Add and remove tasks to see the workspace resize.' },
  { id: 'todo', label: 'React TodoMVC (external)', description: 'Manage tasks in an independently deployed React application.' },
]

const makeTheme = mode => createTheme({
  palette: {
    mode,
    primary: { main: mode === 'dark' ? '#a9baff' : '#3659bd' },
    ...(mode === 'light' && {
    background: { default: '#f4f6fb', paper: '#fff' },
    text: { primary: '#16233b', secondary: '#53637c' },
    }),
  },
  typography: { fontFamily: 'Inter, system-ui, sans-serif', h4: { fontWeight: 750 } },
  shape: { borderRadius: 12 },
})

const entry = '/experiments/compatibility/index.html'
const childEntry = '/frame/catalog'
const catalogBase = '/catalog'
const controller = createPathnameController()
const catalogRoute = controller.delegate({ base: catalogBase, entry, fallback: '/products' })
const params = new URLSearchParams(location.search)
if (params.has('catalogOrigin')) sessionStorage.setItem('catalogOrigin', params.get('catalogOrigin'))

function Host() {
  const view = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  const path = catalogRoute.childPath(view)
  const choice = path ? 'catalog' : view.path === '/tasks' ? 'tasks' : view.path === '/external-tasks' ? 'todo' : 'home'
  const [mode, setMode] = React.useState('light')
  const [menu, setMenu] = React.useState(false)
  const [dialog, setDialog] = React.useState(null)
  const [saved, setSaved] = React.useState('')
  const theme = React.useMemo(() => makeTheme(mode), [mode])
  const current = pages.find(page => page.id === choice)
  // The demo encodes the host origin in the child entry so document reloads keep it.
  const childUrl = new URL(childEntry + '/' + btoa(location.origin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''),
    sessionStorage.getItem('catalogOrigin') ?? location.origin)
  const renderCatalogInHost = childUrl.origin === location.origin
  if (renderCatalogInHost) childUrl.pathname += '/workspace'
  const tasksUrl = new URL(entry, location.origin)
  tasksUrl.searchParams.set('tasksFor', location.origin)
  function select(page) {
    setMenu(false)
    controller.navigate({ catalog: catalogBase + '/products', tasks: '/tasks', todo: '/external-tasks', home: '/overview' }[page])
  }
  function pickMetadata(_input, { signal }) {
    return new Promise(resolve => {
      function finish(value) {
        signal.removeEventListener('abort', abort)
        setDialog(current => current === finish ? null : current)
        resolve(value)
      }
      function abort() { finish(null) }
      signal.addEventListener('abort', abort, { once: true })
      setDialog(() => finish)
    })
  }
  const navigation = <List disablePadding>
    {pages.map(page => <ListItemButton key={page.id} component="button" selected={page.id === choice}
      aria-current={page.id === choice ? 'page' : undefined} onClick={() => select(page.id)}
      sx={{ borderRadius: 1, width: '100%', mb: 0.5 }}>
      <ListItemText primary={page.label} />
    </ListItemButton>)}
  </List>
  return <ThemeProvider theme={theme}>
    <CssBaseline />
    <Box component="header" sx={{ bgcolor: '#172743', color: '#fff', px: { xs: 2, md: 4 }, py: 2 }}>
      <Stack direction="row" alignItems="center" spacing={1.5}>
        <Box aria-hidden="true" sx={{
          display: 'grid', placeItems: 'center', width: 36, height: 36,
          bgcolor: '#466bd1', borderRadius: 1, fontWeight: 800,
        }}>M</Box>
        <Typography variant="h6" fontWeight={750} sx={{ flex: 1 }}>Minister</Typography>
        <Button color="inherit" sx={{ display: { md: 'none' } }} onClick={() => setMenu(true)}>Menu</Button>
        <Button color="inherit" onClick={() => setMode(mode === 'light' ? 'dark' : 'light')}>
          {mode === 'light' ? 'Dark theme' : 'Light theme'}
        </Button>
        <Chip label="Workspace" size="small" sx={{ bgcolor: '#314564', color: '#fff' }} />
      </Stack>
    </Box>
    <Drawer open={menu} onClose={() => setMenu(false)}>
      <Box component="nav" aria-label="Mobile navigation" sx={{ width: 240, p: 2 }}>{navigation}</Box>
    </Drawer>
    <Dialog open={!!dialog} onClose={() => dialog?.(null)} aria-labelledby="picker-title">
      <DialogTitle id="picker-title">Shared metadata</DialogTitle>
      <DialogActions>
        <Button autoFocus onClick={() => dialog?.(null)}>Cancel</Button>
        <Button onClick={() => dialog?.('Summer collection')}>Summer collection</Button>
      </DialogActions>
    </Dialog>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '224px minmax(0, 1fr)' }, minHeight: 'calc(100vh - 72px)' }}>
      <Box component="nav" aria-label="Workspace navigation" sx={{
        display: { xs: 'none', md: 'block' }, bgcolor: 'background.paper', borderRight: { md: '1px solid' }, borderColor: 'divider', px: 2, py: 2.5,
      }}>
        {navigation}
      </Box>
      <Box component="main" sx={{ minWidth: 0, p: { xs: 2, md: 4 } }}>
        <Stack spacing={0.75} sx={{ mb: 3 }}>
          <Typography className="isolation-probe" component="h1" variant="h4">{current.label}</Typography>
          <Typography color="text.secondary">{current.description}</Typography>
        </Stack>
        {saved && <Typography role="status">Saved {saved}</Typography>}
        {choice === 'home'  ? (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            {pages.slice(1).map(page => <Paper key={page.id} variant="outlined" sx={{ flex: 1 }}>
              <ListItemButton component="button" onClick={() => select(page.id)} sx={{ width: '100%', p: 2.5 }}>
                <ListItemText primary={page.label} secondary={page.description} />
              </ListItemButton>
            </Paper>)}
          </Stack>
        ) : (
          <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
            {choice === 'catalog'
              ? <>
                {renderCatalogInHost && <MinisterOutlet name="workspace" isolateInstances />}
                <Box sx={renderCatalogInHost ? { '& iframe': {
                  position: 'absolute', width: 1, height: '1px !important', visibility: 'hidden', pointerEvents: 'none',
                } } : undefined}>
                  <MinisterApp key="catalog" appId="catalog" title="Workspace" url={childUrl.href}
                    height={renderCatalogInHost ? 1 : 'auto'} minHeight={480} maxHeight={1000}
                    path={path} routeEpoch={view.epoch} onNavigate={catalogRoute.onNavigate}
                    sharedState={{ theme: mode }} portal capabilities={{ 'metadata.pick': pickMetadata }}
                    events={{ 'catalog.saved': value => setSaved(value.name) }}
                    renderStatus={(status, retry) => status.phase === 'failed' ? <Button onClick={retry}>Retry catalog</Button> : null} />
                </Box>
              </>
              : choice === 'tasks'
                ? <MinisterApp key="tasks" appId="tasks" title="Workspace" url={tasksUrl.href} height="auto" minHeight={180} maxHeight={1800} />
                : <MinisterApp key="todo" appId="todo" mode="plain" title="Workspace" url="https://todomvc.com/examples/react/dist/" height={760} />}
          </Paper>
        )}
      </Box>
    </Box>
  </ThemeProvider>
}

const root = createRoot(document.getElementById('root'))
if (/^\/(?:native(?:\/|$)|frame\/native\/catalog(?:\/|$))/.test(location.pathname)) {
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
  root.render(<MinisterProvider><Host /></MinisterProvider>)
}

import React from 'react'
import { createRoot } from 'react-dom/client'
import {
  Box, Button, Chip, CssBaseline, Dialog, DialogActions, DialogTitle, Drawer, List, ListItemButton, ListItemText,
  Paper, Stack, ThemeProvider, Typography, createTheme,
} from '@mui/material'
import { connectMinister } from '@norejs/next-microapp'
import { MinisterApp } from '@norejs/next-microapp/react'
import { createPathnameController } from '@norejs/next-microapp/router'

const pages = [
  { id: 'home', label: 'Overview', description: 'Choose an application to open in the workspace.' },
  { id: 'catalog', label: 'Catalog', description: 'Manage products and update their availability.' },
  { id: 'todo', label: 'React TodoMVC', description: 'Manage tasks in an independently deployed React application.' },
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
const controller = createPathnameController()
const catalogRoute = controller.delegate({ base: '/catalog', entry, fallback: '/products' })
const params = new URLSearchParams(location.search)
if (params.has('catalogOrigin')) sessionStorage.setItem('catalogOrigin', params.get('catalogOrigin'))

function Host() {
  const view = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  const path = catalogRoute.childPath(view)
  const choice = path ? 'catalog' : view.path.startsWith('/tasks') ? 'todo' : 'home'
  const [mode, setMode] = React.useState('light')
  const [menu, setMenu] = React.useState(false)
  const [picker, setPicker] = React.useState(null)
  const [saved, setSaved] = React.useState('')
  const theme = React.useMemo(() => makeTheme(mode), [mode])
  const current = pages.find(page => page.id === choice)
  // The demo encodes the host origin in the child entry so document reloads keep it.
  const childUrl = new URL(childEntry + '/' + btoa(location.origin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''),
    sessionStorage.getItem('catalogOrigin') ?? location.origin)
  function select(page) {
    setMenu(false)
    controller.navigate({ catalog: '/catalog/products', todo: '/tasks', home: '/overview' }[page])
  }
  function pick(_input, { signal }) {
    return new Promise(resolve => {
      function finish(value) {
        signal.removeEventListener('abort', abort)
        setPicker(current => current === finish ? null : current)
        resolve(value)
      }
      function abort() { finish(null) }
      signal.addEventListener('abort', abort, { once: true })
      setPicker(() => finish)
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
    <Dialog open={!!picker} onClose={() => picker?.(null)} aria-labelledby="picker-title">
      <DialogTitle id="picker-title">Shared metadata</DialogTitle>
      <DialogActions>
        <Button autoFocus onClick={() => picker?.(null)}>Cancel</Button>
        <Button onClick={() => picker?.('Summer collection')}>Summer collection</Button>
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
              ? <MinisterApp key="catalog" appId="catalog" title="Workspace" url={childUrl.href}
                height="auto" minHeight={480} maxHeight={1000}
                path={path} routeEpoch={view.epoch} onNavigate={catalogRoute.onNavigate}
                sharedState={{ theme: mode }} capabilities={{ 'metadata.pick': pick }}
                events={{ 'catalog.saved': value => setSaved(value.name) }}
                renderStatus={(status, retry) => status.phase === 'failed' ? <Button onClick={retry}>Retry catalog</Button> : null} />
              : <MinisterApp key="todo" appId="todo" mode="plain" title="Workspace" url="https://todomvc.com/examples/react/dist/" height={760} />}
          </Paper>
        )}
      </Box>
    </Box>
  </ThemeProvider>
}

const root = createRoot(document.getElementById('root'))
if (location.pathname.startsWith(childEntry + '/')) {
  const encodedHost = location.pathname.split('/')[3]
  const hostOrigin = atob(encodedHost.replaceAll('-', '+').replaceAll('_', '/'))
  const client = connectMinister({ hostOrigin, appVersion: 'catalog-demo' })
  const { default: Catalog } = await import('./catalog.jsx')
  root.render(<Catalog client={client} documentBase={childEntry + '/' + encodedHost} />)
} else {
  root.render(<Host />)
}

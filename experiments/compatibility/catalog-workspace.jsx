import React from 'react'
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Drawer, List, ListItemButton, ListItemText,
  Paper, Stack, ThemeProvider, Typography, createTheme,
} from '@mui/material'
import { FolderOpen, Moon, Sun } from 'lucide-react'
import { MinisterApp, MinisterOutlet, MinisterProvider } from '@norejs/next-microapp/react'
import { createPathnameController } from '@norejs/next-microapp/router'
import { catalogBase, catalogOverview, catalogTasks, catalogExternal } from './showcase-paths.mjs'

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
  typography: { fontFamily: 'Inter, system-ui, sans-serif', h5: { fontWeight: 750 }, button: { textTransform: 'none', fontWeight: 650 } },
  shape: { borderRadius: 12 },
})

const childEntry = '/frame/catalog'
const controller = createPathnameController()
const catalogRoute = controller.delegate({ base: catalogBase, fallback: '/products' })
const params = new URLSearchParams(location.search)
if (params.has('catalogOrigin')) sessionStorage.setItem('catalogOrigin', params.get('catalogOrigin'))

export function CatalogWorkspace() {
  const view = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  const path = catalogRoute.childPath(view)
  const pathname = view.path.split(/[?#]/, 1)[0]
  const choice = pathname === catalogOverview ? 'home'
    : pathname === catalogTasks ? 'tasks' : pathname === catalogExternal ? 'todo' : 'catalog'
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
  const tasksUrl = new URL('/frame/tasks', location.origin)
  tasksUrl.searchParams.set('tasksFor', location.origin)
  function select(page) {
    setMenu(false)
    controller.navigate({ catalog: catalogBase + '/products', tasks: catalogTasks, todo: catalogExternal, home: catalogOverview }[page])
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
  const navigation = <List disablePadding sx={{ display: { xs: 'grid', md: 'flex' }, gap: 0.5 }}>
    {pages.map(page => <ListItemButton key={page.id} component="button" selected={page.id === choice}
      aria-current={page.id === choice ? 'page' : undefined} onClick={() => select(page.id)}
      sx={{ borderRadius: 1, width: { xs: '100%', md: 'auto' }, py: 0.25, px: 1.25 }}>
      <ListItemText primary={page.label} slotProps={{ primary: { variant: 'body2' } }} />
    </ListItemButton>)}
  </List>
  return <MinisterProvider>
    <ThemeProvider theme={theme}>
      <Box data-catalog-workspace sx={{ bgcolor: 'background.default', color: 'text.primary' }}>
        <Stack direction="row" spacing={1} sx={{
          alignItems: 'center', justifyContent: 'space-between', px: 2, py: 0.75,
          borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper',
        }}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <Typography component={choice === 'catalog' ? 'h2' : 'span'} className="isolation-probe" variant="subtitle2" sx={{ fontWeight: 750 }}>
              Catalog
            </Typography>
            <Button size="small" sx={{ display: { md: 'none' } }} onClick={() => setMenu(true)}>Menu</Button>
            <Box component="nav" aria-label="Workspace navigation" sx={{ display: { xs: 'none', md: 'block' } }}>{navigation}</Box>
          </Stack>
          <Button size="small" variant="outlined" startIcon={mode === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            onClick={() => setMode(mode === 'light' ? 'dark' : 'light')}>
            {mode === 'light' ? 'Dark theme' : 'Light theme'}
          </Button>
        </Stack>
        <Drawer open={menu} onClose={() => setMenu(false)}>
          <Box component="nav" aria-label="Mobile navigation" sx={{ width: 240, p: 2 }}>{navigation}</Box>
        </Drawer>
        <Dialog open={!!dialog} onClose={() => dialog?.(null)} aria-labelledby="picker-title" aria-describedby="picker-description"
          fullWidth maxWidth="xs">
          <DialogTitle id="picker-title">Shared metadata</DialogTitle>
          <DialogContent>
            <DialogContentText id="picker-description" sx={{ mb: 1.75 }}>Choose a collection for this product.</DialogContentText>
            <Button variant="outlined" startIcon={<FolderOpen size={17} />} onClick={() => dialog?.('Summer collection')}
              fullWidth sx={{ justifyContent: 'flex-start', borderColor: 'divider', px: 1.5, py: 1 }}>
              Summer collection
            </Button>
          </DialogContent>
          <DialogActions>
            <Button autoFocus onClick={() => dialog?.(null)}>Cancel</Button>
          </DialogActions>
        </Dialog>
        <Box sx={{ minWidth: 0, ...(choice !== 'catalog' && { p: { xs: 1.5, md: 2 } }) }}>
          {choice !== 'catalog' && <Stack spacing={0.75} sx={{ mb: 3 }}>
            <Typography className="isolation-probe" component="h2" variant="h5">{current.label}</Typography>
            <Typography color="text.secondary">{current.description}</Typography>
          </Stack>}
          {saved && <Alert severity="success" role="status" sx={{ mx: 2, mt: 1 }}>Saved {saved}</Alert>}
          {choice === 'home' ? (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              {pages.slice(1).map(page => <Paper key={page.id} variant="outlined" sx={{ flex: 1 }}>
                <ListItemButton component="button" onClick={() => select(page.id)} sx={{ width: '100%', p: 2.5 }}>
                  <ListItemText primary={page.label} secondary={page.description} />
                </ListItemButton>
              </Paper>)}
            </Stack>
          ) : (
            <Paper variant={choice === 'catalog' ? 'elevation' : 'outlined'} elevation={0}
              sx={{ overflow: 'hidden', borderRadius: choice === 'catalog' ? 0 : undefined }}>
              {choice === 'catalog'
                ? <>
                  {renderCatalogInHost && <MinisterOutlet name="workspace" isolateInstances />}
                  <Box sx={renderCatalogInHost ? { '& iframe': {
                    position: 'absolute', width: '1px', height: '1px !important', visibility: 'hidden', pointerEvents: 'none',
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
  </MinisterProvider>
}

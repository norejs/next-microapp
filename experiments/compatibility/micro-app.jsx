import React, { useEffect, useRef, useState } from 'react'
import {
  Box, Button, Chip, CssBaseline, Divider, Link as MuiLink, Paper, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, ThemeProvider, Typography, createTheme,
} from '@mui/material'
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router'
import {
  MicroApp, MinisterChildProvider, MinisterProvider, useMinisterActions, useMinisterNavigate, useMinisterSharedState,
} from '@norejs/next-microapp/react'
import { MinisterChildRouter, MinisterRouterProvider } from '@norejs/next-microapp/router'
import { routerBase, runtimeCheckBase } from './showcase-paths.mjs'

const themes = Object.fromEntries(['light', 'dark'].map(mode => [mode, createTheme({
  palette: {
    mode,
    primary: { main: mode === 'light' ? '#244aec' : '#a4b6ff' },
    background: mode === 'light' ? { default: '#f3f5f9', paper: '#ffffff' }
      : { default: '#111521', paper: '#191f2e' },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: 'Inter, system-ui, sans-serif',
    h4: { fontWeight: 750, letterSpacing: '-0.04em' },
    h5: { fontWeight: 720, letterSpacing: '-0.035em' },
    button: { textTransform: 'none', fontWeight: 650 },
  },
  ...(mode === 'dark' && {
    components: {
      MuiButton: { styleOverrides: { root: {
        '&.MuiButton-textPrimary, &.MuiButton-outlinedPrimary': { color: '#b4c2ff' },
        '&.MuiButton-outlinedPrimary': { borderColor: '#697ba8' },
      } } },
      MuiInputLabel: { styleOverrides: { root: { color: '#aeb9cf' } } },
    },
  }),
})]))

const frameStyle = { display: 'block', width: '100%', border: 0 }

function WorkspaceTheme({ mode = 'light', children }) {
  return <ThemeProvider theme={themes[mode]}>
    <CssBaseline />
    {children}
  </ThemeProvider>
}

function Host({ mode }) {
  const navigate = useMinisterNavigate()
  const [theme, setTheme] = useState('light')
  const [active, setActive] = useState(true)
  const [open, setOpen] = useState(true)
  const [saved, setSaved] = useState(0)
  const [aborted, setAborted] = useState(false)
  const [allowWait, setAllowWait] = useState(true)
  const base = runtimeCheckBase + '/' + mode
  const [options] = useState(() => new URLSearchParams(location.search))
  const otherOrigin = options.get('otherOrigin') ?? location.origin

  const capabilities = allowWait ? { wait(_value, { signal }) {
    return new Promise(resolve => signal.addEventListener('abort', () => {
      setAborted(true)
      resolve(null)
    }, { once: true }))
  } } : {}
  const go = path => navigate({ action: 'push', path: base + path })

  if (mode === 'shared-state') {
    return <WorkspaceTheme>
      <Button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>Change theme</Button>
      <MinisterProvider sharedState={theme === 'light' ? { locale: 'en', theme } : {}}>
        <MicroApp src="/frame/micro/native/products" title="Catalog" height={350} />
      </MinisterProvider>
    </WorkspaceTheme>
  }

  if (mode === 'native-plain') {
    return <WorkspaceTheme>
      <Box sx={{ p: 3 }}>
        <Button variant="outlined" onClick={() => go('/products')}>Catalog list</Button>
        <Paper variant="outlined" sx={{ mt: 2, overflow: 'hidden' }}>
          <MicroApp src="/frame/micro/native-plain" title="Catalog" height={360} style={frameStyle}
            routing={{ base, fallback: '/products' }} />
        </Paper>
      </Box>
    </WorkspaceTheme>
  }

  return (
    <WorkspaceTheme mode={theme}>
      <Box component="header" sx={{
        display: 'flex', alignItems: 'center', gap: 1.5, minHeight: 68, px: { xs: 2, md: 3 },
        borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper',
      }}>
        <Box aria-hidden="true" sx={{
          display: 'grid', placeItems: 'center', width: 36, height: 36, borderRadius: 1,
          bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 800,
        }}>M</Box>
        <Typography variant="h6" sx={{ fontWeight: 750, flex: 1 }}>Minister Frame</Typography>
        <Button variant="outlined" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>Change theme</Button>
      </Box>
      <Box sx={{
        display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '220px minmax(0, 1fr)' },
        minHeight: 'calc(100vh - 68px)',
      }}>
        <Stack component="nav" aria-label="Catalog navigation" spacing={0.5} sx={{
          p: 2.5, bgcolor: 'background.paper', borderRight: { md: 1 }, borderColor: { md: 'divider' },
          '& button': { justifyContent: 'start' },
        }}>
          <Typography variant="overline" color="text.secondary">Catalog navigation</Typography>
          <Button variant="contained" disableElevation onClick={() => go('/products')}>Catalog list</Button>
          <Button onClick={() => go('/products/1')}>Product one</Button>
          <Button onClick={() => go('/products/2?tag=one&tag=two#stock')}>Product two</Button>
          <Divider sx={{ py: 0.5 }} />
          <Typography variant="overline" color="text.secondary">Runtime checks</Typography>
          <Button onClick={() => go('/products/2?tag=one&tag=two#history')}>Product hash</Button>
          <Button onClick={() => go('/products/1?slow=1')}>Slow product</Button>
          <Button onClick={() => go('/redirect')}>Redirect mismatch</Button>
          <Button aria-pressed={active} onClick={() => setActive(!active)}>Toggle delegate</Button>
          <Button aria-pressed={open} onClick={() => setOpen(!open)}>Toggle workspace</Button>
          <Button onClick={() => setAllowWait(false)}>Revoke wait</Button>
        </Stack>
        <Box component="main" sx={{
          display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
          alignContent: 'start', gap: 2, width: '100%', maxWidth: 1440, mx: 'auto', p: { xs: 2, md: 4 },
        }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{
            gridColumn: '1 / -1', justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1,
          }}>
            <Typography component="h1" variant="h4">Catalog workspace</Typography>
            <Stack direction="row" spacing={0.75}>
              <Button href="/micro/native/products/2?tag=one&tag=two#stock"
                variant={mode === 'native' ? 'contained' : 'outlined'} disableElevation
                aria-current={mode === 'native' ? 'page' : undefined}>Native routing</Button>
              <Button href="/micro/controlled/products/2?tag=one&tag=two#stock"
                variant={mode === 'controlled' ? 'contained' : 'outlined'} disableElevation
                aria-current={mode === 'controlled' ? 'page' : undefined}>Controlled routing</Button>
            </Stack>
          </Stack>
          <MinisterProvider sharedState={{ locale: 'en', theme }}>
            <Paper variant="outlined" sx={{ gridColumn: '1 / -1', overflow: 'hidden' }}>
              <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1.25} sx={{
                px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider', alignItems: 'center',
              }}>
                <Chip size="small" color={open && active ? 'success' : 'default'}
                  label={open ? active ? 'Routing active' : 'Routing paused' : 'Workspace closed'} />
                <Typography variant="body2" color="text.secondary">
                  Saved events <Box component="span" aria-label="Saved count" sx={{ fontWeight: 700 }}>{saved}</Box>
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Call cancelled <Box component="span" aria-label="Call cancelled">{String(aborted)}</Box>
                </Typography>
              </Stack>
              <Box sx={{ '& > [role="alert"], & > [role="status"]': { p: 2 } }}>
                {open && <MicroApp src={'/frame/micro/' + mode} title="Catalog" active={active}
                  height={350} style={frameStyle} routing={{ base, mode, fallback: '/products' }} timeout={1200}
                  events={{ saved: () => setSaved(count => count + 1) }} capabilities={capabilities} />}
                {!open && <Typography color="text.secondary" sx={{ p: 3 }}>Open the catalog from the navigation.</Typography>}
              </Box>
            </Paper>
            <Paper variant="outlined" sx={{ overflow: 'hidden', alignSelf: 'start' }}>
              <Typography component="h2" variant="subtitle2" sx={{ px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider' }}>
                Automatic height
              </Typography>
              <MinisterProvider sharedState={{ locale: 'en-GB' }}>
                <MicroApp src={otherOrigin + '/frame/micro/secondary?host=' + encodeURIComponent(location.origin)}
                  title="Secondary" style={frameStyle} height="auto" minHeight={100} />
              </MinisterProvider>
            </Paper>
          </MinisterProvider>
          <Paper variant="outlined" sx={{ overflow: 'hidden', alignSelf: 'start' }}>
            <Typography component="h2" variant="subtitle2" sx={{ px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider' }}>
              URL-only embed
            </Typography>
            <MicroApp src={otherOrigin + '/frame/micro/plain'} title="Plain" height={100} style={frameStyle} />
          </Paper>
        </Box>
      </Box>
    </WorkspaceTheme>
  )
}

function CatalogPage() {
  const { product } = useParams()
  const location = useLocation()
  const productTwo = '/products/2?tag=one&tag=two#stock'
  return <>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography component="h1" variant="h5">{product ? 'Product ' + product : 'Products'}</Typography>
      {product && <MuiLink component={Link} to="/products" underline="hover" variant="body2">All products</MuiLink>}
    </Stack>
    <Typography aria-label="Child route" variant="caption" sx={{
      display: 'block', color: 'text.secondary', fontFamily: 'monospace', overflowWrap: 'anywhere',
    }}>{location.pathname + location.search + location.hash}</Typography>
    {product ? <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1} sx={{ my: 2, alignItems: 'center' }}>
      <Chip variant="outlined" size="small" label={'SKU 00' + product} />
      <Chip color="success" size="small" label="In stock" />
      <MuiLink component={Link} to={productTwo} underline="hover" variant="body2">View product two</MuiLink>
    </Stack> : <Table size="small" aria-label="Products" sx={{ my: 1 }}>
      <TableHead><TableRow><TableCell>Product</TableCell><TableCell>SKU</TableCell><TableCell>Status</TableCell></TableRow></TableHead>
      <TableBody>
        <TableRow><TableCell><MuiLink component={Link} to="/products/1" underline="hover">View product one</MuiLink></TableCell>
          <TableCell>001</TableCell><TableCell>In stock</TableCell></TableRow>
        <TableRow><TableCell><MuiLink component={Link} to={productTwo} underline="hover">View product two</MuiLink></TableCell>
          <TableCell>002</TableCell><TableCell>In stock</TableCell></TableRow>
      </TableBody>
    </Table>}
  </>
}

function CatalogRoutes() {
  return <Routes>
    <Route path="/products" element={<CatalogPage />} />
    <Route path="/products/:product" element={<CatalogPage />} />
  </Routes>
}

function HostAwareContent({ mode, contentRef }) {
  const state = useMinisterSharedState()
  const { emit, invoke } = useMinisterActions()
  const [request, setRequest] = useState('')
  const [expanded, setExpanded] = useState(false)
  const documentBase = '/frame/micro/' + mode
  const [effects, setEffects] = useState(0)

  useEffect(() => { setEffects(count => count + 1) }, [])
  return <WorkspaceTheme mode={state.theme === 'dark' ? 'dark' : 'light'}>
    <Box component="main" ref={contentRef} sx={{ p: mode === 'secondary' ? 2 : { xs: 2, sm: 3 } }}>
      {mode === 'secondary' ? <>
        <Typography component="h1" variant="subtitle2">Secondary workspace</Typography>
        <Button size="small" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>Toggle height</Button>
        {expanded && <Paper variant="outlined" sx={{ height: 300, p: 2 }}>Extra content</Paper>}
      </> : <>
        {mode === 'controlled'
          ? <MinisterChildRouter documentBase={documentBase}><CatalogRoutes /></MinisterChildRouter>
          : <BrowserRouter basename={documentBase}><CatalogRoutes /></BrowserRouter>}
        <Paper variant="outlined" sx={{ p: 2, mb: 1.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
            <TextField label="Draft" size="small" sx={{ flex: 1 }} />
            <Button variant="contained" disableElevation onClick={() => emit('saved')}>Save product</Button>
            <Button variant="outlined" onClick={() => {
              setRequest('pending')
              invoke('wait').then(() => setRequest('completed'), error => setRequest(error.code))
            }}>Wait for host</Button>
          </Stack>
          {request && <Typography aria-label="Request status" variant="body2" sx={{ mt: 1 }}>{request}</Typography>}
        </Paper>
      </>}
      <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1.5} sx={{ color: 'text.secondary' }}>
        <Typography variant="caption">Theme <span aria-label="Theme">{state.theme ?? 'local-theme'}</span></Typography>
        <Typography variant="caption">Locale <span aria-label="Locale">{state.locale ?? 'local-locale'}</span></Typography>
        <Typography variant="caption">Effect runs <output aria-label="Effect runs">{effects}</output></Typography>
      </Stack>
    </Box>
  </WorkspaceTheme>
}

function Child({ mode }) {
  const contentRef = useRef(null)
  if (mode === 'plain') return <WorkspaceTheme>
    <Box sx={{ p: 2 }}>
      <Typography component="h1" variant="subtitle2">Plain iframe</Typography>
    </Box>
  </WorkspaceTheme>
  if (mode === 'native-plain') {
    return <WorkspaceTheme>
      <Box sx={{ p: 3 }}>
        <BrowserRouter basename="/frame/micro/native-plain"><CatalogRoutes /></BrowserRouter>
      </Box>
    </WorkspaceTheme>
  }
  const hostOrigin = new URLSearchParams(location.search).get('host') ?? undefined
  return <MinisterChildProvider hostOrigin={hostOrigin} contentRef={contentRef}>
    <HostAwareContent mode={mode} contentRef={contentRef} />
  </MinisterChildProvider>
}

function RouterHost() {
  const location = useLocation()
  const navigate = useNavigate()
  return <MinisterRouterProvider>
    <nav aria-label="Host router">
      <Link to="/catalog/products" state={{ menu: 'catalog' }}>Catalog list</Link>{' '}
      <Link to="/reports/products/2?tag=one&tag=two#stock" state={{ menu: 'reports' }}>Reports detail</Link>{' '}
      <button onClick={() => navigate('/reports/products?filter=stock#results', { state: { menu: 'filter' } })}>
        Filter reports
      </button>
    </nav>
    <output aria-label="Host router location">{location.pathname + location.search + location.hash}</output>
    <output aria-label="Host router state">{location.state?.menu ?? 'none'}</output>
    <MicroApp src="/frame/micro/native-plain" title="Router catalog" height={300}
      routing={{ base: routerBase + '/catalog', fallback: '/products' }} />
    <MinisterProvider sharedState={{ locale: 'en-GB' }}>
      <MicroApp src="/frame/micro/controlled" title="Router reports" height={350}
        routing={{ base: routerBase + '/reports', mode: 'controlled', fallback: '/products' }} />
    </MinisterProvider>
  </MinisterRouterProvider>
}

export function RouterWorkspace() {
  return <BrowserRouter basename={routerBase}><RouterHost /></BrowserRouter>
}

export function MicroAppFixture() {
  const [first, second, third] = location.pathname.split('/').slice(1)
  return first === 'frame' ? <Child mode={third} /> : <Host mode={location.pathname.slice(runtimeCheckBase.length + 1).split('/')[0]} />
}

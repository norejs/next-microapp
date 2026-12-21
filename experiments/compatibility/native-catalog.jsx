import React from 'react'
import { AppBar, Box, Button, CssBaseline, List, ListItemButton, Paper, Toolbar, Typography } from '@mui/material'
import { BrowserRouter } from 'react-router'
import { MinisterApp } from '@norejs/next-microapp/react'
import { CatalogPages } from './catalog.jsx'
import { nativeCheckBase } from './showcase-paths.mjs'

const catalogBase = nativeCheckBase + '/catalog'
const frameBase = '/frame/native/catalog'
const overview = nativeCheckBase + '/overview'
const defaultRoute = '/products'

function hostRoute() {
  const { pathname, search, hash } = window.location
  if (pathname === catalogBase) return defaultRoute + search + hash
  if (pathname.startsWith(catalogBase + '/')) return pathname.slice(catalogBase.length) + search + hash
  return null
}

const services = {
  asset: path => new URL(path, new URL('/media/catalog/', location.origin)).href,
  api: path => new URL(path, new URL('/api/', location.origin)).href,
}

export function NativeCatalogApp() {
  return <BrowserRouter basename={frameBase}>
    <CatalogPages services={services} />
  </BrowserRouter>
}

export function NativeWorkspace() {
  const [active, setActive] = React.useState(() => hostRoute() !== null)
  const [visited, setVisited] = React.useState(active)
  const observedRoute = React.useRef(hostRoute() ?? defaultRoute)

  const applyLocation = React.useCallback(() => {
    const route = hostRoute()
    setActive(route !== null)
    if (route !== null) setVisited(true)
  }, [])

  React.useEffect(() => {
    window.addEventListener('popstate', applyLocation)
    return () => window.removeEventListener('popstate', applyLocation)
  }, [applyLocation])

  function select(catalog) {
    if (catalog === active) return
    history.pushState(null, '', catalog ? catalogBase + observedRoute.current : overview)
    applyLocation()
  }

  return <>
    <CssBaseline />
    <AppBar position="static" sx={{ bgcolor: '#172743' }}>
      <Toolbar><Typography variant="h6">Minister</Typography></Toolbar>
    </AppBar>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '208px minmax(0, 1fr)' }, minHeight: 'calc(100vh - 64px)' }}>
      <Box component="nav" aria-label="Workspace navigation" sx={{ p: 2, borderRight: 1, borderColor: 'divider' }}>
        <List disablePadding>
          <ListItemButton component="button" selected={!active} onClick={() => select(false)} sx={{ width: '100%' }}>Overview</ListItemButton>
          <ListItemButton component="button" selected={active} onClick={() => select(true)} sx={{ width: '100%' }}>Catalog</ListItemButton>
        </List>
      </Box>
      <Box component="main" sx={{ p: { xs: 2, md: 4 }, bgcolor: '#f4f6fb', minWidth: 0 }}>
        <Typography component="h1" variant="h4" sx={{ mb: 2, fontWeight: 750 }}>{active ? 'Catalog' : 'Overview'}</Typography>
        {!active && <Button variant="contained" onClick={() => select(true)}>Open Catalog</Button>}
        {visited && <Paper variant="outlined" hidden={!active} sx={{ overflow: 'hidden' }}>
          <MinisterApp url={frameBase} title="Catalog iframe" height="max(640px, calc(100vh - 170px))"
            nativeRouting={{ base: catalogBase, fallback: defaultRoute, active,
              onChange(route) { observedRoute.current = route },
            }} />
        </Paper>}
      </Box>
    </Box>
  </>
}

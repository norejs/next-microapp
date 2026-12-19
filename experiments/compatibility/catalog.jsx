import React from 'react'
import createCache from '@emotion/cache'
import { CacheProvider } from '@emotion/react'
import { Admin, Resource, List, DataTable, Edit, SimpleForm, TextInput, SelectInput, Toolbar, SaveButton, useDelete, useInput, useRecordContext, useRedirect } from 'react-admin'
import { Box, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Drawer, Link, Stack, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router'
import { MinisterWrap, useMinisterState } from '@norejs/next-microapp/react'
import { MinisterRouter } from '@norejs/next-microapp/router'

function WorkspaceLayout({ children }) {
  return <Box component="main" id="main-content" sx={{ px: 2, pb: 2, bgcolor: 'background.default' }}>
    {children}
  </Box>
}

function createDataProvider({ api, onSaved }) {
  async function request(path, options) {
    const response = await fetch(api('catalog' + path), options)
    if (!response.ok) throw new Error('Catalog request failed (' + response.status + ')')
    return response.json()
  }

  return {
    getList: (_resource, params) => request('?' + new URLSearchParams({
      ...params.pagination, q: params.filter.name ?? '', field: params.sort.field, order: params.sort.order,
    })),
    getOne: (_resource, params) => request('/' + encodeURIComponent(params.id)),
    delete: (_resource, params) => request('/' + encodeURIComponent(params.id), { method: 'DELETE' }),
    async update(_resource, params) {
      const result = await request('/' + encodeURIComponent(params.id), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params.data),
      })
      onSaved?.(result.data)
      return result
    },
  }
}

const CatalogServices = React.createContext(null)

function ProductList() {
  return <List filters={[<TextInput key="name" source="name" alwaysOn />]}>
    <DataTable rowClick="edit">
      <DataTable.Col source="id" />
      <DataTable.Col source="name" render={record => (
        <Link component={RouterLink} to={encodeURIComponent(record.id)} onClick={event => event.stopPropagation()}>
          {record.name}
        </Link>
      )} />
      <DataTable.Col source="status" />
    </DataTable>
  </List>
}

function ProductDetails() {
  const { asset } = React.useContext(CatalogServices)
  const record = useRecordContext()
  if (!record) return null
  return <Stack component="section" id="details" direction="row" alignItems="center" spacing={2}>
    <Box component="img" src={asset(record.thumbnail)} alt="Product thumbnail"
      width={72} height={72} sx={{ borderRadius: 1 }} />
    <Stack spacing={0.5}>
      <Typography variant="subtitle2">Product details</Typography>
      <Link component={RouterLink} to="?view=details#details" target="_blank" rel="noopener">
        Open in a new tab
      </Link>
    </Stack>
  </Stack>
}

function EditTools() {
  const { pickMetadata } = React.useContext(CatalogServices)
  const { field } = useInput({ source: 'metadata' })
  const [open, setOpen] = React.useState(false)
  const [error, setError] = React.useState('')
  const trigger = React.useRef(null)
  async function pick() {
    setError('')
    try {
      const value = await pickMetadata(field.value)
      if (value != null) field.onChange(value)
    } catch (failure) {
      setError(failure.message)
    } finally {
      trigger.current?.focus()
    }
  }
  return <>
    {pickMetadata && <Button ref={trigger} onClick={pick}>Select shared metadata</Button>}
    <Typography data-testid="metadata-value" sx={{ color: 'primary.main' }}>Metadata: {field.value || 'None'}</Typography>
    {error && <Typography role="alert">{error}</Typography>}
    <Button onClick={() => setOpen(true)}>Product notes</Button>
    <Drawer anchor="right" open={open} onClose={() => setOpen(false)}>
      <Typography sx={{ p: 3 }}>Inventory notes</Typography>
      <Button autoFocus onClick={() => setOpen(false)}>Close notes</Button>
    </Drawer>
  </>
}

function DeleteProductDialog({ name, onCancel, onConfirm }) {
  const id = React.useId()
  return <Dialog open onClose={onCancel} aria-labelledby={id} aria-describedby={id + '-description'}>
    <DialogTitle id={id}>Delete product</DialogTitle>
    <DialogContent><DialogContentText id={id + '-description'}>
      Delete {name}? This action cannot be undone.
    </DialogContentText></DialogContent>
    <DialogActions>
      <Button autoFocus onClick={onCancel}>Cancel</Button>
      <Button color="error" onClick={onConfirm}>Confirm deletion</Button>
    </DialogActions>
  </Dialog>
}

function ProductToolbar() {
  const record = useRecordContext()
  const redirect = useRedirect()
  const [remove, { isPending }] = useDelete()
  const [confirming, setConfirming] = React.useState(false)
  const [error, setError] = React.useState('')
  const trigger = React.useRef(null)
  const sending = React.useRef(false)

  function cancel() {
    setConfirming(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }

  function confirm() {
    if (!record || sending.current) return
    sending.current = true
    setConfirming(false)
    setError('')
    remove('products', { id: record.id, previousData: record }, {
      onSuccess: () => redirect('list', 'products'),
      onError: failure => {
        sending.current = false
        setError(failure.message)
        requestAnimationFrame(() => trigger.current?.focus())
      },
    })
  }

  const modal = confirming && record
    ? <DeleteProductDialog name={record.name} onCancel={cancel} onConfirm={confirm} />
    : null

  return <Toolbar>
    <SaveButton />
    <Button ref={trigger} color="error" sx={{ ml: 'auto' }} disabled={!record || isPending}
      onClick={() => setConfirming(true)}>Delete</Button>
    {modal}
    {error && <Typography role="alert">{error}</Typography>}
  </Toolbar>
}

function ProductEdit() {
  return <Edit mutationMode="pessimistic"><SimpleForm toolbar={<ProductToolbar />}>
    <ProductDetails />
    <TextInput source="name" required />
    <SelectInput source="status" choices={[{ id: 'draft', name: 'Draft' }, { id: 'active', name: 'Active' }]} />
    <EditTools />
  </SimpleForm></Edit>
}

export function CatalogPages({ services, theme }) {
  const dataProvider = React.useMemo(() => createDataProvider(services), [services])
  return <CatalogServices.Provider value={services}>
    <Admin dataProvider={dataProvider} layout={WorkspaceLayout} theme={theme} darkTheme={null}>
      <Resource name="products" list={ProductList} edit={ProductEdit} />
    </Admin>
  </CatalogServices.Provider>
}

function CatalogApplication({ client, documentBase, target }) {
  const services = React.useMemo(() => ({
    ...client.urls,
    pickMetadata: selected => client.invoke('metadata.pick', { selected }),
    onSaved: record => client.emit('catalog.saved', { name: record.name }),
  }), [client])
  const snapshot = useMinisterState(client)
  const root = React.useRef(null)
  const [overlay, setOverlay] = React.useState(null)
  const cache = React.useMemo(() => target
    ? createCache({ key: 'catalog', container: target.getRootNode() })
    : null, [target])
  React.useEffect(() => {
    if (!target) return client.observeHeight(root.current)
  }, [client, target])
  React.useEffect(() => () => cache?.sheet.flush(), [cache])
  const mode = snapshot.state.theme === 'dark' ? 'dark' : 'light'
  const theme = React.useMemo(() => {
    const portalDefaults = { defaultProps: { container: overlay } }
    const hostWindow = target?.ownerDocument.defaultView
    return {
      palette: { mode, primary: { main: mode === 'dark' ? '#a9baff' : '#3659bd' } },
      components: overlay ? {
        MuiDialog: portalDefaults,
        MuiDrawer: portalDefaults,
        MuiMenu: portalDefaults,
        MuiModal: portalDefaults,
        MuiPopover: portalDefaults,
        MuiPopper: portalDefaults,
        MuiUseMediaQuery: { defaultProps: { matchMedia: hostWindow.matchMedia.bind(hostWindow) } },
      } : undefined,
    }
  }, [mode, overlay, target])

  const content = <div data-testid="catalog-content" ref={root} style={{ display: 'flow-root' }}>
    {target && <div data-catalog-overlays="" ref={setOverlay} />}
    {snapshot.route && (!target || overlay) ? (
      <MinisterRouter client={client} documentBase={documentBase}
        route={{ path: snapshot.route, revision: snapshot.routeRevision }}>
        <style>{'.isolation-probe { color: rgb(177, 22, 50) !important; }'}</style>
        <span className="isolation-probe">Product workspace</span>
        <CatalogPages services={services} theme={theme} />
      </MinisterRouter>
    ) : <p>Connecting to workspace…</p>}
  </div>

  return cache ? <CacheProvider value={cache}>{content}</CacheProvider> : content
}

export default function Catalog({ client, documentBase, renderInHost }) {
  const render = target => <CatalogApplication client={client} documentBase={documentBase} target={target} />
  return renderInHost ? <MinisterWrap outlet="workspace">{render}</MinisterWrap> : render()
}

import React from 'react'
import createCache from '@emotion/cache'
import { CacheProvider } from '@emotion/react'
import { Admin, Resource, List, DataTable, Edit, SimpleForm, TextInput, SelectInput, Toolbar, SaveButton, useDelete, useInput, useRecordContext, useRedirect } from 'react-admin'
import {
  alpha, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
  Divider, Drawer, InputAdornment, Link, Paper, Stack, Typography,
} from '@mui/material'
import { ArrowLeft, ArrowUpRight, NotebookPen, Search, Tags, Trash2 } from 'lucide-react'
import { Link as RouterLink } from 'react-router'
import { MinisterWrap, useMinisterState } from '@norejs/next-microapp/react'
import { MinisterRouter } from '@norejs/next-microapp/router'

function WorkspaceLayout({ children }) {
  return <Box component="main" id="main-content" sx={{ px: { xs: 1.5, sm: 3 }, py: { xs: 2, sm: 2.5 }, bgcolor: 'background.default' }}>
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
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const compactColumn = { display: { xs: 'none', sm: 'table-cell' } }

function ProductImage({ product, preview = false }) {
  const { asset } = React.useContext(CatalogServices)
  return <Box component="img" src={asset(product.thumbnail)} alt={preview ? 'Product thumbnail' : ''}
    loading={preview ? 'eager' : 'lazy'} width={preview ? 320 : 36} height={preview ? 320 : 36}
    sx={{
      display: 'block', flexShrink: 0, objectFit: 'cover', bgcolor: 'action.hover',
      borderRadius: preview ? 2 : 1.25,
      ...(preview && { mx: 'auto', width: '100%', height: 'auto', maxWidth: { xs: 190, sm: 300 }, aspectRatio: '1' }),
    }} />
}

function ProductStatus({ value }) {
  const active = value === 'active'
  return <Chip size="small" label={active ? 'Active' : 'Draft'} variant="outlined" sx={theme => ({
    height: 22, fontWeight: 650, fontSize: 11,
    color: active ? (theme.palette.mode === 'dark' ? theme.palette.success.light : theme.palette.success.dark) : 'text.secondary',
    bgcolor: active ? alpha(theme.palette.success.main, 0.09) : 'action.hover',
    borderColor: active ? alpha(theme.palette.success.main, 0.20) : 'divider',
  })} />
}

function ProductIdentity({ product }) {
  return <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
    <ProductImage product={product} />
    <Box sx={{ minWidth: 0 }}>
      <Link component={RouterLink} to={encodeURIComponent(product.id)} onClick={event => event.stopPropagation()}
        underline="hover" color="text.primary" sx={{ fontSize: 13, fontWeight: 700 }}>
        {product.name}
      </Link>
      <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', lineHeight: 1.25 }}>{product.sku}</Typography>
    </Box>
  </Stack>
}

function ProductList() {
  return <>
    <Typography component="h2" variant="h5">Products</Typography>
    <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>Search the catalog and manage product availability.</Typography>
    <List title={false} filters={[
      <TextInput key="name" source="name" label="Search products" variant="outlined" size="small" alwaysOn
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} /></InputAdornment> } }}
        sx={{ bgcolor: 'background.paper', minWidth: { sm: 235 } }} />,
    ]} sx={{
      mt: 0.75,
      '& .RaList-main': { minWidth: 0 },
      '& .RaList-content': { boxShadow: 'none', border: 1, borderColor: 'divider', borderRadius: 2, overflowX: 'auto' },
      '& .MuiTableCell-head': { bgcolor: 'action.hover', fontSize: 11, fontWeight: 700, color: 'text.secondary' },
      '& .MuiTableCell-body': { fontSize: 13, py: 0.75 },
      '& .MuiTableRow-root:last-of-type .MuiTableCell-body': { borderBottom: 0 },
    }}>
      <DataTable rowClick="edit" bulkActionButtons={false}>
        <DataTable.Col source="name" label="Product" render={product => <ProductIdentity product={product} />} />
        <DataTable.Col source="category" sx={compactColumn} />
        <DataTable.Col source="stock" label="In stock" align="right" sx={compactColumn}
          render={product => <Typography variant="body2" sx={{ color: product.stock ? 'text.primary' : 'text.secondary' }}>
            {product.stock || 'Sold out'}
          </Typography>} />
        <DataTable.Col source="price" align="right" sx={compactColumn} render={product => money.format(product.price)} />
        <DataTable.Col source="status" align="right" render={product => <ProductStatus value={product.status} />} />
      </DataTable>
    </List>
  </>
}

function ProductHeader() {
  const record = useRecordContext()
  return <Box sx={{ width: '100%', mb: 2.5 }}>
    <Link component={RouterLink} to=".." relative="path" underline="hover"
      sx={{ display: 'inline-flex', gap: 0.75, alignItems: 'center', fontSize: 13, fontWeight: 650 }}>
      <ArrowLeft size={15} /> All products
    </Link>
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1.25, mt: 1 }}>
      <Typography component="h2" variant="h5">{record.name}</Typography>
      <ProductStatus value={record.status} />
    </Stack>
    <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>{record.sku} · {record.category}</Typography>
  </Box>
}

function ProductPreview() {
  const record = useRecordContext()
  return <Paper variant="outlined" component="section" id="details" aria-label="Product preview" sx={{ px: 1.5, pt: 1.5, pb: 1.75 }}>
    <ProductImage product={record} preview />
    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mt: 1.5, gap: 1 }}>
      <Typography component="span" variant="subtitle1" sx={{ fontWeight: 750 }}>{money.format(record.price)}</Typography>
      <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }}>{record.stock} in stock</Typography>
    </Stack>
    <Link component={RouterLink} to="?view=details#details" target="_blank" rel="noopener" underline="hover"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 12, mt: 1 }}>
      Open in a new tab <ArrowUpRight size={14} />
    </Link>
  </Paper>
}

function EditTools() {
  const { pickMetadata } = React.useContext(CatalogServices)
  const record = useRecordContext()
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
    <Divider sx={{ my: 0.5 }} />
    <Stack spacing={1.5}>
      <Typography component="h3" variant="subtitle2">Merchandising</Typography>
      <Typography data-testid="metadata-value" variant="body2" sx={{ color: 'primary.main' }}>
        Metadata: {field.value || 'None'}
      </Typography>
      {error && <Typography role="alert" variant="body2" color="error">{error}</Typography>}
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
        {pickMetadata && <Button ref={trigger} variant="outlined" size="small" startIcon={<Tags size={15} />} onClick={pick}>
          Select shared metadata
        </Button>}
        <Button size="small" color="inherit" startIcon={<NotebookPen size={15} />} onClick={() => setOpen(true)}>Product notes</Button>
      </Stack>
    </Stack>
    <Drawer anchor="right" open={open} onClose={() => setOpen(false)}
      slotProps={{ paper: { sx: { width: 'min(390px, 100vw)', p: 3 } } }}>
      <Typography component="h2" variant="h6">Inventory notes</Typography>
      <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>{record.name} · {record.sku}</Typography>
      <Divider sx={{ my: 2 }} />
      <Typography variant="body2" sx={{ mb: 2 }}>{record.stock} units available</Typography>
      <Button autoFocus variant="outlined" onClick={() => setOpen(false)}>Close notes</Button>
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

  return <Toolbar sx={{
    borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper', gap: 1, flexWrap: 'wrap',
    '&.RaToolbar-mobileToolbar': { position: 'static', boxShadow: 'none' },
  }}>
    <SaveButton />
    <Button ref={trigger} color="error" startIcon={<Trash2 size={16} />} sx={{ ml: 'auto' }} disabled={!record || isPending}
      onClick={() => setConfirming(true)}>Delete</Button>
    {modal}
    {error && <Typography role="alert">{error}</Typography>}
  </Toolbar>
}

function ProductEdit() {
  return <Edit title={false} mutationMode="pessimistic" sx={{
    '& .RaEdit-main': { mt: 0 },
    '& .RaEdit-card': { boxShadow: 'none', border: 1, borderColor: 'divider', borderRadius: 2, minWidth: 0 },
  }}>
    <SimpleForm toolbar={<ProductToolbar />} sx={{ p: { xs: 2, sm: 3 } }}>
      <ProductHeader />
      <Box sx={{ width: '100%', display: 'grid', gap: 2.5, alignItems: 'start',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) minmax(185px, 32%)' } }}>
        <Stack component="section" aria-label="Product information" spacing={2}>
          <Box>
            <Typography component="h3" variant="subtitle2">Product information</Typography>
            <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>Update how this item appears in the catalog.</Typography>
          </Box>
          <TextInput source="name" required fullWidth variant="outlined" helperText={false} />
          <SelectInput source="status" fullWidth variant="outlined" helperText={false}
            choices={[{ id: 'draft', name: 'Draft' }, { id: 'active', name: 'Active' }]} />
          <EditTools />
        </Stack>
        <ProductPreview />
      </Box>
    </SimpleForm>
  </Edit>
}

function makeCatalogTheme(mode, overlay, hostWindow) {
  const portalDefaults = { defaultProps: { container: overlay } }
  return {
    palette: {
      mode,
      primary: { main: mode === 'dark' ? '#a9baff' : '#3659bd' },
      ...(mode === 'light' && {
        background: { default: '#f6f8fc', paper: '#fff' },
        text: { primary: '#16233b', secondary: '#526180' },
        divider: '#e3e8f1',
      }),
    },
    shape: { borderRadius: 9 },
    typography: {
      fontFamily: 'Inter, system-ui, sans-serif',
      h5: { fontSize: '1.55rem', fontWeight: 750, letterSpacing: '-.035em' },
      subtitle2: { fontWeight: 720 },
      button: { textTransform: 'none', fontWeight: 650 },
    },
    components: {
      MuiButton: { defaultProps: { disableElevation: true } },
      ...(overlay && {
        MuiDialog: portalDefaults,
        MuiDrawer: portalDefaults,
        MuiMenu: portalDefaults,
        MuiModal: portalDefaults,
        MuiPopover: portalDefaults,
        MuiPopper: portalDefaults,
        MuiUseMediaQuery: { defaultProps: { matchMedia: hostWindow.matchMedia.bind(hostWindow) } },
      }),
    },
  }
}

const lightTheme = makeCatalogTheme('light')

export function CatalogPages({ services, theme = lightTheme }) {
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
  const theme = React.useMemo(() => makeCatalogTheme(mode, overlay, target?.ownerDocument.defaultView), [mode, overlay, target])

  const content = <div data-testid="catalog-content" ref={root} style={{ display: 'flow-root' }}>
    {target && <div data-catalog-overlays="" ref={setOverlay} />}
    {snapshot.route && (!target || overlay) ? (
      <MinisterRouter client={client} documentBase={documentBase}
        route={{ path: snapshot.route, revision: snapshot.routeRevision }}>
        <style>{'.isolation-probe { color: rgb(177, 22, 50) !important; }'}</style>
        <span className="isolation-probe" data-testid="catalog-style-probe" hidden />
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

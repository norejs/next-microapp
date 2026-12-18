import React from 'react'
import { Admin, Resource, List, DataTable, Edit, SimpleForm, TextInput, SelectInput, useInput } from 'react-admin'
import { Box, Button, Drawer, Typography } from '@mui/material'
import { useMinisterState } from '@norejs/next-microapp/react'
import { MinisterRouter } from '@norejs/next-microapp/router'

function WorkspaceLayout({ children }) {
  return <Box component="main" id="main-content" sx={{ px: 2, pb: 2, bgcolor: 'background.default' }}>
    {children}
  </Box>
}

async function request(path, options) {
  const response = await fetch('/api/catalog' + path, options)
  if (!response.ok) throw new Error('Catalog request failed (' + response.status + ')')
  return response.json()
}

const createDataProvider = client => ({
  getList: (_resource, params) => request('?' + new URLSearchParams({
    ...params.pagination, q: params.filter.name ?? '', field: params.sort.field, order: params.sort.order,
  })),
  getOne: (_resource, params) => request('/' + encodeURIComponent(params.id)),
  async update(_resource, params) {
    const result = await request('/' + encodeURIComponent(params.id), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params.data),
    })
    client.emit('catalog.saved', { name: result.data.name })
    return result
  },
})

const CatalogClient = React.createContext(null)

function ProductList() {
  return <List filters={[<TextInput key="name" source="name" alwaysOn />]}>
    <DataTable rowClick="edit"><DataTable.Col source="id" /><DataTable.Col source="name" /><DataTable.Col source="status" /></DataTable>
  </List>
}

function EditTools() {
  const client = React.useContext(CatalogClient)
  const { field } = useInput({ source: 'metadata' })
  const [open, setOpen] = React.useState(false)
  const [error, setError] = React.useState('')
  const trigger = React.useRef(null)
  async function pick() {
    setError('')
    try {
      const value = await client.invoke('metadata.pick', { selected: field.value })
      if (value != null) field.onChange(value)
    } catch (failure) {
      setError(failure.message)
    } finally {
      trigger.current?.focus()
    }
  }
  return <>
    <Button ref={trigger} onClick={pick}>Select shared metadata</Button>
    <Typography data-testid="metadata-value" sx={{ color: 'primary.main' }}>Metadata: {field.value || 'None'}</Typography>
    {error && <Typography role="alert">{error}</Typography>}
    <Button onClick={() => setOpen(true)}>Product notes</Button>
    <Drawer anchor="right" open={open} onClose={() => setOpen(false)}>
      <Typography sx={{ p: 3 }}>Inventory notes</Typography>
      <Button autoFocus onClick={() => setOpen(false)}>Close notes</Button>
    </Drawer>
  </>
}

function ProductEdit() {
  return <Edit mutationMode="pessimistic"><SimpleForm>
    <TextInput source="name" required />
    <SelectInput source="status" choices={[{ id: 'draft', name: 'Draft' }, { id: 'active', name: 'Active' }]} />
    <EditTools />
  </SimpleForm></Edit>
}

export default function Catalog({ client, documentBase }) {
  const dataProvider = React.useMemo(() => createDataProvider(client), [client])
  const snapshot = useMinisterState(client)
  const root = React.useRef(null)
  React.useEffect(() => client.observeHeight(root.current), [])
  const mode = snapshot.state.theme === 'dark' ? 'dark' : 'light'
  return <div data-testid="catalog-content" ref={root} style={{ display: 'flow-root' }}>
    {snapshot.route ? (
      <MinisterRouter client={client} documentBase={documentBase}
        route={{ path: snapshot.route, revision: snapshot.routeRevision }}>
        <style>{'.isolation-probe { color: rgb(177, 22, 50) !important; }'}</style>
        <span className="isolation-probe">Product workspace</span>
        <CatalogClient.Provider value={client}>
          <Admin dataProvider={dataProvider} layout={WorkspaceLayout}
            theme={{ palette: { mode, primary: { main: mode === 'dark' ? '#a9baff' : '#3659bd' } } }}
            darkTheme={null}>
            <Resource name="products" list={ProductList} edit={ProductEdit} />
          </Admin>
        </CatalogClient.Provider>
      </MinisterRouter>
    ) : <p>Connecting to workspace…</p>}
  </div>
}

import React from 'react'
import { Admin, Resource, List, DataTable, Edit, SimpleForm, TextInput, SelectInput, useInput } from 'react-admin'
import { Button, Drawer, Typography } from '@mui/material'
import { connectMinister } from '@norejs/next-microapp'
import { useMinisterState } from '@norejs/next-microapp/react'
import { MinisterRouter } from '@norejs/next-microapp/router'

const hostOrigin = new URLSearchParams(location.search).get('hostOrigin')
const client = connectMinister({ hostOrigin, appVersion: 'catalog-demo' })

async function request(path, options) {
  const response = await fetch('/api/catalog' + path, options)
  if (!response.ok) throw new Error('Catalog request failed (' + response.status + ')')
  return response.json()
}

const dataProvider = {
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
}

function ProductList() {
  return <List filters={[<TextInput key="name" source="name" alwaysOn />]}>
    <DataTable rowClick="edit"><DataTable.Col source="id" /><DataTable.Col source="name" /><DataTable.Col source="status" /></DataTable>
  </List>
}

function EditTools() {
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

export default function Catalog() {
  const snapshot = useMinisterState(client)
  if (!snapshot.route) return <p>Connecting to workspace…</p>
  const mode = snapshot.state.theme === 'dark' ? 'dark' : 'light'
  return <MinisterRouter client={client} route={{ path: snapshot.route, revision: snapshot.routeRevision }}>
    <style>{'.isolation-probe { color: rgb(177, 22, 50) !important; }'}</style>
    <span className="isolation-probe">Product workspace</span>
    <Admin dataProvider={dataProvider} theme={{ palette: { mode, primary: { main: mode === 'dark' ? '#a9baff' : '#3659bd' } } }} darkTheme={null}>
      <Resource name="products" list={ProductList} edit={ProductEdit} />
    </Admin>
  </MinisterRouter>
}

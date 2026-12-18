import React from 'react'
import { Admin, Resource, List, DataTable, Edit, SimpleForm, TextInput, SelectInput } from 'react-admin'
import fakeDataProvider from 'ra-data-fakerest'

const provider = fakeDataProvider({
  products: Array.from({ length: 32 }, (_, index) => ({
    id: index + 1,
    name: 'Product ' + String(index + 1).padStart(2, '0'),
    status: index % 2 ? 'draft' : 'active',
  })),
}, false, 120)

function ProductList() {
  return <List filters={[<TextInput key="name" source="name" alwaysOn />]}>
    <DataTable rowClick="edit"><DataTable.Col source="id" /><DataTable.Col source="name" /><DataTable.Col source="status" /></DataTable>
  </List>
}

function ProductEdit() {
  return <Edit mutationMode="pessimistic"><SimpleForm>
    <TextInput source="name" required />
    <SelectInput source="status" choices={[{ id: 'draft', name: 'Draft' }, { id: 'active', name: 'Active' }]} />
  </SimpleForm></Edit>
}

export default function Catalog() {
  return <Admin dataProvider={provider}>
    <Resource name="products" list={ProductList} edit={ProductEdit} />
  </Admin>
}

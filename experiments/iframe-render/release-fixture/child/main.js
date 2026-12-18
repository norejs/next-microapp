import { connectMinister } from '@norejs/next-microapp'

document.querySelector('#build').textContent = __MINISTER_FIXTURE_APP_VERSION__
const label = document.createElement('p')
label.id = 'role'
const inventory = document.createElement('output')
inventory.id = 'inventory'
const result = document.createElement('output')
result.id = 'capability'

function button(text, action) {
  const node = document.createElement('button')
  node.textContent = text
  node.addEventListener('click', action)
  return node
}

const hostOrigin = new URLSearchParams(location.search).get('hostOrigin')
const client = hostOrigin ? connectMinister({ hostOrigin, appVersion: __MINISTER_FIXTURE_APP_VERSION__ }) : null
client?.subscribe(() => { label.textContent = client.getSnapshot().state.role ?? '' })

async function readInventory(method) {
  const response = await fetch('/api/item', { method })
  const data = await response.json()
  inventory.textContent = response.status + ':' + (data.quantity ?? '-')
}

document.body.append(label,
  button('Read inventory', () => readInventory('GET')),
  button('Save inventory', () => readInventory('POST')), inventory,
  button('Check host session', async () => {
    try { result.textContent = await client.invoke('session.check') }
    catch (error) { result.textContent = error.code }
  }), result)

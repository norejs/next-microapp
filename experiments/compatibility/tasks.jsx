import React from 'react'
import { Box, Button, Checkbox, CssBaseline, FormControlLabel, Stack, TextField, Typography } from '@mui/material'

export default function Tasks({ client }) {
  const content = React.useRef(null)
  const [tasks, setTasks] = React.useState([])
  const [draft, setDraft] = React.useState('')
  React.useEffect(() => client.observeHeight(content.current), [client])

  function add(event) {
    event.preventDefault()
    const title = draft.trim()
    if (!title) return
    const id = crypto.randomUUID()
    setTasks(previous => [...previous, { id, title, done: false }])
    setDraft('')
  }

  return <Box ref={content} sx={{ display: 'flow-root', p: 3, fontFamily: 'system-ui' }}>
    <CssBaseline />
    <Typography component="h2" variant="h6" sx={{ mb: 2 }}>Task list</Typography>
    <Stack component="form" direction="row" spacing={1} onSubmit={add}>
      <TextField label="New task" size="small" value={draft} onChange={event => setDraft(event.target.value)} />
      <Button type="submit" variant="contained">Add task</Button>
    </Stack>
    {tasks.length > 0 && <Stack component="ul" spacing={1} sx={{ pl: 0, my: 2, listStyle: 'none' }}>
      {tasks.map(task => <Stack key={task.id} component="li" direction="row" alignItems="center"
        justifyContent="space-between" sx={{ borderBottom: '1px solid #e0e4ec', minHeight: 48 }}>
        <FormControlLabel label={task.title} control={<Checkbox checked={task.done}
          onChange={event => {
            const done = event.target.checked
            setTasks(previous => previous.map(item => item.id === task.id ? { ...item, done } : item))
          }} />} />
        <Button aria-label={'Remove ' + task.title} onClick={() =>
          setTasks(previous => previous.filter(item => item.id !== task.id))}>Remove</Button>
      </Stack>)}
    </Stack>}
  </Box>
}

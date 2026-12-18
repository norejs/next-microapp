import React, { useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as Select from '@radix-ui/react-select'

export { default as pickerCSS } from './picker.css?inline'

// shadcn New York Dialog and Select wrappers, with explicit portal containers.
export function Picker({ container, onResult, initialValue }) {
  const [value, setValue] = useState(initialValue === '高级' ? '高级' : '标准')
  const trigger = useRef(null)

  function moveFocus(event) {
    if (event.key !== 'Tab' || event.defaultPrevented) return
    const content = event.currentTarget
    const stops = [...content.querySelectorAll('button:not(:disabled)')]
    const current = stops.indexOf(content.getRootNode().activeElement)
    if (current === -1) return
    const offset = event.shiftKey ? -1 : 1
    event.preventDefault()
    stops[(current + offset + stops.length) % stops.length].focus()
  }

  return <Dialog.Root open onOpenChange={open => { if (!open) onResult(null) }}>
    <Dialog.Portal container={container}>
      <Dialog.Overlay data-slot="dialog-overlay" className="fixed inset-0 z-50 bg-black/50" />
      <Dialog.Content data-slot="dialog-content"
        className="fixed top-1/2 left-1/2 z-50 grid w-[min(32rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-lg border border-input bg-background p-6 text-foreground shadow-lg outline-none"
        onKeyDown={moveFocus}
        onOpenAutoFocus={event => {
          event.preventDefault()
          trigger.current?.focus()
        }}
        onCloseAutoFocus={event => event.preventDefault()}>
        <Dialog.Title data-slot="dialog-title" className="text-lg font-semibold text-primary">选择元数据</Dialog.Title>
        <Dialog.Description className="text-sm">为当前工作区设置级别。</Dialog.Description>
        <Select.Root value={value} onValueChange={setValue}>
          <Select.Trigger ref={trigger} data-slot="select-trigger" aria-label="元数据级别"
            className="flex w-fit items-center gap-3 rounded-md border border-input px-3 py-2 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring">
            <Select.Value />
            <Select.Icon aria-hidden>⌄</Select.Icon>
          </Select.Trigger>
          <Select.Portal container={container}>
            <Select.Content data-slot="select-content" position="popper" sideOffset={4}
              className="z-[60] min-w-32 rounded-md border border-input bg-popover text-foreground shadow-md">
              <Select.Viewport className="p-1">
                {['标准', '高级'].map(item => <Select.Item key={item} value={item}
                  className="relative cursor-default rounded-sm py-1.5 pr-8 pl-2 text-sm outline-none focus:bg-accent">
                  <Select.ItemText>{item}</Select.ItemText>
                  <Select.ItemIndicator className="absolute right-2">✓</Select.ItemIndicator>
                </Select.Item>)}
              </Select.Viewport>
            </Select.Content>
          </Select.Portal>
        </Select.Root>
        <div className="flex justify-end gap-2">
          <Dialog.Close className="rounded-md border border-input px-3 py-2 text-sm">取消</Dialog.Close>
          <button className="rounded-md bg-primary px-3 py-2 text-sm text-white"
            onClick={() => onResult(value)}>确认</button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

'use client'

import { useEffect, useRef } from 'react'
import { Input } from '@/components/ui/input'

interface RenameInputProps {
  currentName: string
  onConfirm: (newName: string) => void
  onCancel: () => void
}

export function RenameInput({ currentName, onConfirm, onCancel }: RenameInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus()
      // Select all text (file name pre-filled)
      inputRef.current.select()
    }
  }, [])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      const value = inputRef.current?.value.trim()
      if (value && value !== currentName) {
        onConfirm(value)
      } else {
        onCancel()
      }
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onCancel()
    }
  }

  return (
    <Input
      ref={inputRef}
      defaultValue={currentName}
      onKeyDown={handleKeyDown}
      onBlur={() => {
        const value = inputRef.current?.value.trim()
        if (value && value !== currentName) {
          onConfirm(value)
        } else {
          onCancel()
        }
      }}
      className="h-6 px-1 py-0 text-sm bg-transparent border border-border rounded-none min-w-[80px]"
    />
  )
}

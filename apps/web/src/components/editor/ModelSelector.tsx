'use client'

import { useEffect, useRef, useState } from 'react'
import type { AIModel, AIProviderStatus } from '@itecify/shared'
import { useAIStore } from '@/lib/ai/useAIStore'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

const models: { value: AIModel; label: string; provider: string }[] = [
  { value: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6', provider: 'claude' },
  { value: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', provider: 'claude' },
]

export function ModelSelector() {
  const [providerStatus, setProviderStatus] = useState<Record<string, AIProviderStatus>>({})
  const [open, setOpen] = useState(false)
  const { selectedModel, setSelectedModel } = useAIStore()
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    async function poll() {
      try {
        const res = await fetch('http://localhost:3002/api/ai/status')
        const data = await res.json()
        setProviderStatus(data.providers)
      } catch {
        // silently ignore fetch errors
      }
    }
    poll()
    const id = setInterval(poll, 30_000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    function handleMouseDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleMouseDown)
    return () => document.removeEventListener('mousedown', handleMouseDown)
  }, [])

  const currentModel = models.find((m) => m.value === selectedModel)
  const currentModelLabel = currentModel?.label ?? selectedModel
  const currentProvider = currentModel?.provider ?? 'claude'
  const currentStatus = providerStatus[currentProvider]

  return (
    <div ref={containerRef} className="relative border-b border-border p-2">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-1.5 text-sm w-full rounded hover:bg-accent transition-colors"
      >
        <span
          className={cn(
            'w-2 h-2 rounded-full shrink-0',
            currentStatus === 'available' ? 'bg-green-500' : 'bg-destructive'
          )}
        />
        <span className="flex-1 text-left truncate">{currentModelLabel}</span>
        <ChevronDown className="h-3 w-3 shrink-0" />
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 w-full shadow-md border border-border bg-popover rounded-md py-1 z-50">
          {models.map((m) => (
            <button
              key={m.value}
              onClick={() => {
                setSelectedModel(m.value)
                setOpen(false)
              }}
              className={cn(
                'flex items-center gap-2 w-full px-3 py-1.5 text-sm hover:bg-accent transition-colors',
                selectedModel === m.value && 'font-medium'
              )}
            >
              <span
                className={cn(
                  'w-2 h-2 rounded-full shrink-0',
                  providerStatus[m.provider] === 'available' ? 'bg-green-500' : 'bg-destructive'
                )}
              />
              {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

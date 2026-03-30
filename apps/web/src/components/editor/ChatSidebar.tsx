'use client'

import { useEffect, useRef, useState } from 'react'
import * as Y from 'yjs'
import type { Socket } from 'socket.io-client'
import type { ServerToClientEvents, ClientToServerEvents, AISuggestion } from '@itecify/shared'
import { YDOC_KEYS } from '@itecify/shared'
import { useAIStore } from '@/lib/ai/useAIStore'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Send, Square } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ModelSelector } from './ModelSelector'

interface ChatSidebarProps {
  ydoc: Y.Doc
  socket: Socket<ServerToClientEvents, ClientToServerEvents>
  projectId: string
  activeFilePath: string | null
}

export function ChatSidebar({ ydoc, socket, projectId, activeFilePath }: ChatSidebarProps) {
  const [input, setInput] = useState('')
  const [streamingSuggestionId, setStreamingSuggestionId] = useState<string | null>(null)
  const { chatMessages, addMessage, updateMessage, selectedModel } = useAIStore()
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Y.Map observer for streaming tokens
  useEffect(() => {
    if (!streamingSuggestionId) return
    const suggestionsMap = ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)
    const handler = () => {
      const suggestion = suggestionsMap.get(streamingSuggestionId)
      if (!suggestion) return
      updateMessage(streamingSuggestionId, { content: suggestion.code })
      if (suggestion.status === 'done') {
        updateMessage(streamingSuggestionId, {
          content: suggestion.code,
          status: 'done',
        })
        setStreamingSuggestionId(null)
      }
    }
    suggestionsMap.observe(handler)
    handler() // initial read in case suggestion was already written
    return () => suggestionsMap.unobserve(handler)
  }, [ydoc, streamingSuggestionId, updateMessage])

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  async function handleSubmit() {
    if (!input.trim() || streamingSuggestionId) return
    const prompt = input.trim()
    setInput('')

    // Step 1: Add user message to Zustand store
    const userMsgId = crypto.randomUUID()
    addMessage({ id: userMsgId, role: 'user', content: prompt, status: 'done' })

    // Step 2: Call HTTP POST to get suggestionId
    const fileKey = activeFilePath ?? ''
    try {
      const res = await fetch('http://localhost:3002/api/ai/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, prompt, fileKey, model: selectedModel }),
      })
      if (!res.ok) throw new Error(`Server error: ${res.status}`)
      const { suggestionId } = await res.json()

      // Step 3: Add assistant placeholder message
      addMessage({ id: suggestionId, role: 'assistant', content: '', status: 'streaming' })
      setStreamingSuggestionId(suggestionId)
    } catch {
      addMessage({
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Failed to send request.',
        status: 'error',
      })
    }
  }

  function handleAbort() {
    if (streamingSuggestionId) {
      socket.emit('ai:abort', { projectId, suggestionId: streamingSuggestionId })
    }
  }

  return (
    <div className="flex flex-col h-full">
      <ModelSelector />
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {chatMessages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <p className="text-sm font-medium text-foreground">Ask the AI</p>
            <p className="text-xs text-muted-foreground mt-1">
              Describe what you need. The active file is included as context.
            </p>
          </div>
        )}
        {chatMessages.map((msg) => (
          <div
            key={msg.id}
            className={cn(
              'rounded-lg px-3 py-2 text-sm max-w-[90%]',
              msg.role === 'user'
                ? 'bg-secondary self-end ml-auto'
                : 'bg-card border border-border self-start'
            )}
          >
            {msg.role === 'assistant' && msg.status === 'streaming' && msg.content === '' ? (
              <Skeleton className="h-4 w-32" />
            ) : msg.role === 'assistant' && msg.status === 'done' && msg.content === '' ? (
              <p className="text-muted-foreground italic">No response received.</p>
            ) : (
              <p className="whitespace-pre-wrap break-words">{msg.content}</p>
            )}
            {msg.role === 'assistant' && msg.status === 'streaming' && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-1 h-7 text-xs"
                onClick={handleAbort}
                aria-label="Stop generating"
              >
                <Square className="h-3 w-3 mr-1" />
                Stop
              </Button>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>
      <div className="border-t border-border p-3 flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSubmit()
            }
          }}
          placeholder="Ask the AI about your code..."
          disabled={!!streamingSuggestionId}
          className="flex-1"
          aria-label="Chat message"
        />
        <Button
          size="sm"
          onClick={handleSubmit}
          disabled={!input.trim() || !!streamingSuggestionId}
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import * as Y from 'yjs'
import { YDOC_KEYS, type AISuggestion } from '@itecify/shared'
import SyntaxHighlighter from 'react-syntax-highlighter'
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface SuggestionPanelProps {
  ydoc: Y.Doc
  projectId: string
}

function StatusBadge({ status }: { status: AISuggestion['status'] }) {
  if (status === 'streaming') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-violet-400"
        role="status"
      >
        <span className="bg-violet-500 w-1.5 h-1.5 rounded-full" />
        Streaming
      </span>
    )
  }
  if (status === 'done' || status === 'pending') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-muted-foreground"
        role="status"
      >
        Pending
      </span>
    )
  }
  if (status === 'accepted') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-green-500"
        role="status"
      >
        Accepted
      </span>
    )
  }
  if (status === 'rejected') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-muted-foreground"
        role="status"
      >
        Rejected
      </span>
    )
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-destructive"
      role="status"
    >
      Error
    </span>
  )
}

export function SuggestionPanel({ ydoc, projectId }: SuggestionPanelProps) {
  const [suggestions, setSuggestions] = useState<AISuggestion[]>([])

  useEffect(() => {
    const map = ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)

    const handler = () => {
      const entries: AISuggestion[] = []
      map.forEach((value) => {
        entries.push(value)
      })
      entries.sort((a, b) => b.timestamp - a.timestamp)
      setSuggestions(entries)
    }

    map.observe(handler)
    handler()

    return () => {
      map.unobserve(handler)
    }
  }, [ydoc])

  async function handleAccept(suggestionId: string) {
    await fetch('http://localhost:3002/api/ai/accept', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId, suggestionId }),
    })
  }

  async function handleReject(suggestionId: string) {
    await fetch('http://localhost:3002/api/ai/reject', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId, suggestionId }),
    })
  }

  const active = suggestions.filter(
    (s) => s.status === 'streaming' || s.status === 'done' || s.status === 'pending'
  )
  const history = suggestions.filter(
    (s) => s.status === 'accepted' || s.status === 'rejected'
  )

  if (suggestions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center">
        <p className="text-sm font-medium text-foreground">No suggestions yet</p>
        <p className="text-xs text-muted-foreground mt-1">
          Ask the AI to generate code via the Chat tab.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {active.map((suggestion) => (
        <Card key={suggestion.id} className="p-3">
          <div className="flex items-center justify-between mb-2">
            <StatusBadge status={suggestion.status} />
            <span className="text-xs text-muted-foreground">{suggestion.model}</span>
          </div>
          <div className="max-h-40 overflow-y-auto rounded bg-[#1e1e1e]">
            <SyntaxHighlighter
              language="typescript"
              style={vscDarkPlus}
              customStyle={{ margin: 0, padding: '8px', fontSize: '13px', background: 'transparent' }}
            >
              {suggestion.code || '// Generating...'}
            </SyntaxHighlighter>
          </div>
          {suggestion.explanation && (
            <p className="mt-2 text-sm text-muted-foreground">{suggestion.explanation}</p>
          )}
          {(suggestion.status === 'done' || suggestion.status === 'pending') && (
            <div className="flex gap-2 mt-3">
              <Button
                variant="default"
                size="sm"
                onClick={() => handleAccept(suggestion.id)}
              >
                Accept
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => handleReject(suggestion.id)}
              >
                Reject
              </Button>
            </div>
          )}
        </Card>
      ))}

      {history.length > 0 && (
        <div className="mt-2">
          <p className="text-xs text-muted-foreground font-medium mb-2">History</p>
          <div className="flex flex-col gap-2">
            {history.map((suggestion) => (
              <Card key={suggestion.id} className={cn('p-3')}>
                <div className="flex items-center gap-2">
                  <StatusBadge status={suggestion.status} />
                  <span className="truncate text-xs font-mono text-muted-foreground flex-1">
                    {suggestion.code?.split('\n')[0] ?? ''}
                  </span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

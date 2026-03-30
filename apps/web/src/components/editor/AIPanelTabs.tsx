'use client'

import { useState } from 'react'
import * as Y from 'yjs'
import type { Socket } from 'socket.io-client'
import type { ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'
import { cn } from '@/lib/utils'
import { SuggestionPanel } from './SuggestionPanel'
import { ChatSidebar } from './ChatSidebar'

interface AIPanelTabsProps {
  ydoc: Y.Doc
  socket: Socket<ServerToClientEvents, ClientToServerEvents>
  projectId: string
  activeFilePath: string | null
}

export function AIPanelTabs({ ydoc, socket, projectId, activeFilePath }: AIPanelTabsProps) {
  const [activeTab, setActiveTab] = useState<'suggestions' | 'chat'>('suggestions')

  return (
    <div className="flex flex-col h-full">
      <div className="flex border-b border-border shrink-0">
        <button
          onClick={() => setActiveTab('suggestions')}
          className={cn(
            'flex-1 px-3 py-2 text-sm transition-colors',
            activeTab === 'suggestions'
              ? 'font-medium text-foreground border-b-2 border-primary'
              : 'text-muted-foreground hover:text-foreground'
          )}
          role="tab"
          aria-selected={activeTab === 'suggestions'}
          aria-controls="panel-suggestions"
        >
          Suggestions
        </button>
        <button
          onClick={() => setActiveTab('chat')}
          className={cn(
            'flex-1 px-3 py-2 text-sm transition-colors',
            activeTab === 'chat'
              ? 'font-medium text-foreground border-b-2 border-primary'
              : 'text-muted-foreground hover:text-foreground'
          )}
          role="tab"
          aria-selected={activeTab === 'chat'}
          aria-controls="panel-chat"
        >
          Chat
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab === 'suggestions' ? (
          <div id="panel-suggestions" role="tabpanel" className="h-full overflow-y-auto p-3">
            <SuggestionPanel ydoc={ydoc} projectId={projectId} />
          </div>
        ) : (
          <div id="panel-chat" role="tabpanel" className="h-full">
            <ChatSidebar
              ydoc={ydoc}
              socket={socket}
              projectId={projectId}
              activeFilePath={activeFilePath}
            />
          </div>
        )}
      </div>
    </div>
  )
}

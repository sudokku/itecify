'use client'

import * as Y from 'yjs'
import type { Socket } from 'socket.io-client'
import type { ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'
import { ChatSidebar } from './ChatSidebar'

interface AIPanelTabsProps {
  ydoc: Y.Doc
  socket: Socket<ServerToClientEvents, ClientToServerEvents>
  projectId: string
  activeFilePath: string | null
}

export function AIPanelTabs({ ydoc, socket, projectId, activeFilePath }: AIPanelTabsProps) {
  return (
    <ChatSidebar
      ydoc={ydoc}
      socket={socket}
      projectId={projectId}
      activeFilePath={activeFilePath}
    />
  )
}

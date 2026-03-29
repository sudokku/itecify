'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { io, Socket } from 'socket.io-client'
import type { ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'
import { Button } from '@/components/ui/button'
import { RunButton } from './RunButton'

// SSR-safe dynamic import — two-layer defense per D-12
const TerminalPanel = dynamic(
  () => import('./TerminalPanel').then((m) => ({ default: m.TerminalPanel })),
  { ssr: false },
)

interface EditorShellProps {
  projectId: string
}

export function EditorShell({ projectId }: EditorShellProps) {
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null)
  const [socket, setSocket] = useState<Socket<ServerToClientEvents, ClientToServerEvents> | null>(
    null,
  )
  const [terminalVisible, setTerminalVisible] = useState(true)

  // Hardcoded demo file — Dev 1 wires real file state from Y.Map at merge
  const activeFile = { name: 'index.ts', content: 'console.log("hello from iTECify!")' }

  useEffect(() => {
    const s = io('http://localhost:3002', {
      query: { projectId },
    }) as Socket<ServerToClientEvents, ClientToServerEvents>

    socketRef.current = s
    setSocket(s)

    const handleConnect = () => setSocket(s)
    const handleDisconnect = () => setSocket(null)

    s.on('connect', handleConnect)
    s.on('disconnect', handleDisconnect)

    return () => {
      s.off('connect', handleConnect)
      s.off('disconnect', handleDisconnect)
      s.disconnect()
      socketRef.current = null
    }
  }, [projectId])

  return (
    <div className="flex flex-col h-screen">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-background">
        <span className="text-sm font-medium text-foreground">Editor: {projectId}</span>
        <div className="ml-auto flex items-center gap-2">
          {socket && (
            <RunButton projectId={projectId} activeFile={activeFile} socket={socket} />
          )}
          <Button variant="outline" size="sm" onClick={() => setTerminalVisible((v) => !v)}>
            {terminalVisible ? 'Hide Terminal' : 'Show Terminal'}
          </Button>
        </div>
      </div>
      <div className="flex-1 min-h-0 bg-muted/30 flex items-center justify-center text-muted-foreground text-sm">
        Monaco editor placeholder — Dev 1 Phase 2
      </div>
      <div
        style={{ display: terminalVisible ? 'block' : 'none' }}
        className="h-64 border-t border-border"
      >
        {socket && <TerminalPanel projectId={projectId} socket={socket} />}
      </div>
    </div>
  )
}

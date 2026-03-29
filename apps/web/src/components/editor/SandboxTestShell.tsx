'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { io, Socket } from 'socket.io-client'
import type { ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'
import { RunButton } from './RunButton'

// SSR-safe dynamic import per D-06
const TerminalPanel = dynamic(
  () => import('./TerminalPanel').then((m) => ({ default: m.TerminalPanel })),
  { ssr: false },
)

const PROJECT_ID = 'sandbox-test' // D-03

type LanguageOption = 'node' | 'python'

const LANGUAGE_DEFAULTS: Record<LanguageOption, { filename: string; code: string }> = {
  node: {
    filename: 'index.ts',
    code: "console.log('hello from iTECify!')",
  },
  python: {
    filename: 'index.py',
    code: "print('hello from iTECify!')",
  },
}

export function SandboxTestShell() {
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null)
  const [socket, setSocket] = useState<Socket<ServerToClientEvents, ClientToServerEvents> | null>(
    null,
  )
  const [language, setLanguage] = useState<LanguageOption>('node')
  const [code, setCode] = useState(LANGUAGE_DEFAULTS.node.code)

  // D-01: activeFile.name derived from language selection
  // D-02: activeFile.content bound to textarea state
  const activeFile = {
    name: LANGUAGE_DEFAULTS[language].filename,
    content: code,
  }

  // Socket lifecycle — mirrors EditorShell exactly (D-05)
  useEffect(() => {
    const s = io('http://localhost:3002', {
      query: { projectId: PROJECT_ID },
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
  }, [])

  // Pre-fill code on language switch
  const handleLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const lang = e.target.value as LanguageOption
    setLanguage(lang)
    setCode(LANGUAGE_DEFAULTS[lang].code)
  }

  return (
    <div className="flex flex-col h-screen">
      {/* Header bar */}
      <div className="flex items-center gap-3 px-4 py-2 border-b border-border bg-background">
        <span className="text-sm font-medium text-foreground">Sandbox Test</span>

        {/* Language selector — D-01 */}
        <select
          value={language}
          onChange={handleLanguageChange}
          className="h-8 rounded-md border border-input bg-background px-2 text-sm text-foreground"
        >
          <option value="node">Node.js</option>
          <option value="python">Python</option>
        </select>

        <div className="ml-auto flex items-center gap-2">
          {socket && (
            <RunButton projectId={PROJECT_ID} activeFile={activeFile} socket={socket} />
          )}
        </div>
      </div>

      {/* Textarea for code input — D-02 */}
      <div className="flex-1 min-h-0 p-4 bg-muted/30">
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          spellCheck={false}
          className="w-full h-full resize-none rounded-md border border-input bg-background p-3 font-mono text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          placeholder="Enter code to execute..."
        />
      </div>

      {/* Terminal panel — always visible on test page */}
      <div className="h-72 border-t border-border">
        {socket && <TerminalPanel projectId={PROJECT_ID} socket={socket} />}
      </div>
    </div>
  )
}

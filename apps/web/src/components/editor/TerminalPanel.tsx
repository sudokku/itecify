'use client'
import '@xterm/xterm/css/xterm.css'
import { useEffect, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'
import type {
  ServerToClientEvents,
  ClientToServerEvents,
  SandboxStatus,
} from '@itecify/shared'

interface TerminalPanelProps {
  projectId: string
  socket: Socket<ServerToClientEvents, ClientToServerEvents>
}

const VS_DARK_THEME = {
  background: '#1e1e1e',
  foreground: '#d4d4d4',
  cursor: '#aeafad',
  cursorAccent: '#1e1e1e',
  selectionBackground: '#264f78',
  black: '#1e1e1e',
  red: '#f44747',
  green: '#608b4e',
  yellow: '#dcdcaa',
  blue: '#569cd6',
  magenta: '#c678dd',
  cyan: '#4ec9b0',
  white: '#d4d4d4',
  brightBlack: '#808080',
  brightRed: '#f44747',
  brightGreen: '#b5cea8',
  brightYellow: '#d7ba7d',
  brightBlue: '#9cdcfe',
  brightMagenta: '#c678dd',
  brightCyan: '#4ec9b0',
  brightWhite: '#ffffff',
}

function statusDotColor(status: SandboxStatus): string {
  switch (status) {
    case 'running':
    case 'idle':
      return 'bg-green-500'
    case 'creating':
      return 'bg-yellow-500'
    case 'error':
      return 'bg-destructive'
    case 'stopped':
    default:
      return 'bg-muted-foreground'
  }
}

export function TerminalPanel({ projectId, socket }: TerminalPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [sandboxStatus, setSandboxStatus] = useState<SandboxStatus>('stopped')

  // Track sandbox status — scoped to projectId (Pitfall 5)
  useEffect(() => {
    const handleStatus = (id: string, status: SandboxStatus) => {
      if (id === projectId) setSandboxStatus(status)
    }
    socket.on('sandbox:status', handleStatus)
    return () => {
      socket.off('sandbox:status', handleStatus)
    }
  }, [socket, projectId])

  // Terminal initialization — inside useEffect for SSR safety (Pattern 1)
  useEffect(() => {
    if (!containerRef.current) return

    // Guard against StrictMode double-invocation (Pitfall 4)
    let disposed = false

    async function init() {
      const { Terminal } = await import('@xterm/xterm')
      const { FitAddon } = await import('@xterm/addon-fit')
      const { WebLinksAddon } = await import('@xterm/addon-web-links')

      if (disposed || !containerRef.current) return

      // Create terminal with VS Dark theme (D-05)
      const terminal = new Terminal({
        theme: VS_DARK_THEME,
        cursorBlink: true,
        fontFamily: '"Geist Mono", "Fira Code", monospace',
        fontSize: 13,
      })

      const fitAddon = new FitAddon()

      // Load addons BEFORE open() — Pattern 2
      terminal.loadAddon(fitAddon)
      terminal.loadAddon(new WebLinksAddon())

      terminal.open(containerRef.current)
      fitAddon.fit()

      // Minimal greeting (Claude's discretion)
      terminal.writeln('\x1b[90miTECify sandbox ready.\x1b[0m')

      // TERM-02: user input → server (terminal:input)
      const inputDisposable = terminal.onData((data) => {
        socket.emit('terminal:input', data)
      })

      // TERM-03: server output → terminal (terminal:output)
      const handleOutput = (data: string) => terminal.write(data)
      socket.on('terminal:output', handleOutput)

      // sandbox:error display in terminal with red ANSI (Pattern 8, Claude's discretion)
      const handleError = (id: string, message: string) => {
        if (id === projectId) {
          terminal.write(`\r\n\x1b[31mError: ${message}\x1b[0m\r\n`)
        }
      }
      socket.on('sandbox:error', handleError)

      // TERM-04: ResizeObserver drives fitAddon.fit() and terminal:resize (D-13, Pattern 3)
      const ro = new ResizeObserver(() => {
        if (!containerRef.current || containerRef.current.offsetWidth === 0) return
        fitAddon.fit()
        socket.emit('terminal:resize', terminal.cols, terminal.rows)
      })
      ro.observe(containerRef.current)

      return () => {
        inputDisposable.dispose()
        socket.off('terminal:output', handleOutput)
        socket.off('sandbox:error', handleError)
        ro.disconnect()
        terminal.dispose()
      }
    }

    let cleanup: (() => void) | undefined
    init().then((fn) => {
      cleanup = fn
    })

    return () => {
      disposed = true
      cleanup?.()
    }
  }, [socket, projectId])

  const dotColor = statusDotColor(sandboxStatus)

  return (
    <div className="flex flex-col h-full">
      <div ref={containerRef} className="flex-1 min-h-0" />
      <div className="flex items-center gap-2 px-3 py-1 border-t border-border bg-muted/50 text-xs text-muted-foreground">
        <span className={`inline-block size-2 rounded-full ${dotColor}`} />
        <span>Sandbox: {sandboxStatus}</span>
      </div>
    </div>
  )
}

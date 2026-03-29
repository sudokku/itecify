'use client'

import { useEffect, useState } from 'react'
import { Play } from 'lucide-react'
import type { Socket } from 'socket.io-client'
import type {
  ServerToClientEvents,
  ClientToServerEvents,
  SandboxStatus,
} from '@itecify/shared'
import { Button } from '@/components/ui/button'

interface RunButtonProps {
  projectId: string
  activeFile: { name: string; content: string }
  socket: Socket<ServerToClientEvents, ClientToServerEvents>
}

type Language = 'node' | 'python'

function detectLanguage(filename: string): Language | null {
  const ext = filename.split('.').pop()?.toLowerCase()
  if (ext === 'ts' || ext === 'tsx' || ext === 'js' || ext === 'mjs') return 'node'
  if (ext === 'py') return 'python'
  return null
}

export function RunButton({ projectId, activeFile, socket }: RunButtonProps) {
  const [status, setStatus] = useState<SandboxStatus | null>(null)

  useEffect(() => {
    const handleStatus = (id: string, s: SandboxStatus) => {
      if (id === projectId) setStatus(s)
    }
    socket.on('sandbox:status', handleStatus)
    return () => {
      socket.off('sandbox:status', handleStatus)
    }
  }, [socket, projectId])

  const language = detectLanguage(activeFile.name)
  const isDisabled = !language || status === 'creating' || status === 'running'

  const handleRun = () => {
    if (!language) return
    socket.emit(
      'sandbox:run',
      projectId,
      { [activeFile.name]: activeFile.content },
      activeFile.name,
      language,
    )
  }

  return (
    <Button onClick={handleRun} disabled={isDisabled} size="sm" variant="default">
      <Play data-icon="inline-start" className="size-3.5" />
      Run
    </Button>
  )
}

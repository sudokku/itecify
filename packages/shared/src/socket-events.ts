export type SandboxStatus = 'creating' | 'running' | 'idle' | 'stopped' | 'error'

export interface ServerToClientEvents {
  'terminal:output': (data: string) => void
  'sandbox:status': (projectId: string, status: SandboxStatus) => void
  'ai:status': (status: 'thinking' | 'streaming' | 'done' | 'error') => void
}

export interface ClientToServerEvents {
  'terminal:input': (data: string) => void
  'ai:suggest': (projectId: string, context: string) => void
}

export interface AISocketEvents {
  'ai:suggest': (projectId: string, context: string) => void
  'ai:status': (status: 'thinking' | 'streaming' | 'done' | 'error') => void
}

export type SandboxStatus = 'creating' | 'running' | 'idle' | 'stopped' | 'error'

export interface ServerToClientEvents {
  'terminal:output': (data: string) => void
  'sandbox:status': (projectId: string, status: SandboxStatus) => void
  'sandbox:error': (projectId: string, message: string, stderr?: string) => void
  'ai:status': (projectId: string, status: 'thinking' | 'streaming' | 'done' | 'error') => void
}

export interface ClientToServerEvents {
  'terminal:input': (data: string) => void
  'sandbox:run': (projectId: string, files: Record<string, string>, entrypoint: string, language: 'node' | 'python') => void
  'sandbox:stop': (projectId: string) => void
  'terminal:resize': (cols: number, rows: number) => void
  'ai:suggest': (payload: { projectId: string; prompt: string; fileKey: string }) => void
  'ai:abort': (payload: { projectId: string; suggestionId: string }) => void
}

export interface AISocketEvents {
  'ai:suggest': (payload: { projectId: string; prompt: string; fileKey: string }) => void
  'ai:status': (projectId: string, status: 'thinking' | 'streaming' | 'done' | 'error') => void
}

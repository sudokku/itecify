export const PORTS = {
  FRONTEND: 3000,
  HOCUSPOCUS: 3001,
  EXPRESS: 3002,
  POSTGRES: 5432,
} as const

export const SANDBOX = {
  MEMORY_LIMIT: '256m',
  CPU_LIMIT: 0.5,
  PID_LIMIT: 100,
  EXEC_TIMEOUT_MS: 30_000,
  IDLE_TIMEOUT_MS: 15 * 60 * 1000,
} as const

export const AI_PEER = {
  NAME: 'iTECify AI',
  COLOR: '#8b5cf6',
} as const

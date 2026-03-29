import { SANDBOX } from '@itecify/shared'

/**
 * Supported sandbox languages. Maps to Docker image names.
 */
export type SandboxLanguage = 'node' | 'python'

/**
 * A single chunk of output from an executing process.
 * The async generator in CodeExecutor yields these.
 */
export interface ExecChunk {
  stream: 'stdout' | 'stderr'
  data: string
}

/**
 * Options for creating a sandbox container.
 */
export interface SandboxOptions {
  language: SandboxLanguage
}

/**
 * Thrown when code execution exceeds the timeout limit.
 * The container continues running -- only the exec process is killed.
 */
export class TimeoutError extends Error {
  constructor() {
    super(`Execution timed out after ${SANDBOX.EXEC_TIMEOUT_MS}ms`)
    this.name = 'TimeoutError'
  }
}

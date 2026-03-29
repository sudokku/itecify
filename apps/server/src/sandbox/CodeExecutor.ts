import Docker from 'dockerode'
import { ExecChunk, TimeoutError } from './types'

export class CodeExecutor {
  private docker: Docker

  constructor(docker?: Docker) {
    this.docker = docker ?? new Docker()
  }

  /**
   * Write files into the container at /app using tar-stream putArchive.
   * All files are created with uid:gid 1000:1000.
   * Nested directory paths get explicit directory entries to preserve ownership.
   */
  async writeFiles(container: Docker.Container, files: Record<string, string>): Promise<void> {
    throw new Error('Not implemented — see Plan 10-03')
  }

  /**
   * Execute a command in the container and yield stdout/stderr chunks.
   * Kills the exec process (not the container) on timeout.
   * Throws TimeoutError if execution exceeds timeoutMs.
   */
  async *executeWithTimeout(
    container: Docker.Container,
    cmd: string[],
    timeoutMs: number
  ): AsyncGenerator<ExecChunk, void, unknown> {
    throw new Error('Not implemented — see Plan 10-03')
  }
}

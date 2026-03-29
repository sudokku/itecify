import { PassThrough } from 'stream'
import Docker from 'dockerode'
import tar from 'tar-stream'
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
    const pack = tar.pack()

    // Track directories already added to avoid duplicates
    const addedDirs = new Set<string>()

    for (const [filename, content] of Object.entries(files)) {
      // For nested paths, add explicit directory entries with correct ownership.
      // Without this, Docker creates parent dirs owned by root (Research finding #6).
      const parts = filename.split('/')
      if (parts.length > 1) {
        // Build all intermediate directory paths
        for (let i = 1; i < parts.length; i++) {
          const dirPath = parts.slice(0, i).join('/') + '/'
          if (!addedDirs.has(dirPath)) {
            pack.entry({ name: dirPath, type: 'directory', uid: 1000, gid: 1000, mode: 0o755 })
            addedDirs.add(dirPath)
          }
        }
      }
      // Add the file entry
      pack.entry({ name: filename, uid: 1000, gid: 1000, mode: 0o644 }, content)
    }

    pack.finalize()

    // putArchive extracts the tar into the container at /app (WORKDIR, owned by uid 1000)
    await container.putArchive(pack, { path: '/app' })
  }

  /**
   * Execute a command in the container and yield stdout/stderr chunks.
   *
   * Uses bash wrapper to capture PID: `echo $$ >&2; exec <cmd>`.
   * On timeout, kills the exec process via a second exec (not the container).
   * Throws TimeoutError if execution exceeds timeoutMs.
   *
   * CRITICAL: Tty must be false for demuxStream to work (Research finding #3).
   * CRITICAL: Listen for 'end' on the raw stream, not PassThrough (Research finding #8).
   * CRITICAL: Kill exec must use Detach: true (Research finding #7).
   */
  async *executeWithTimeout(
    container: Docker.Container,
    cmd: string[],
    timeoutMs: number
  ): AsyncGenerator<ExecChunk, void, unknown> {
    // Wrap command to emit PID as first stderr line, then exec into user command.
    // `exec` replaces bash with the user command so kill -9 on $$ kills it (Research finding #4).
    const wrappedCmd = ['bash', '-c', `echo $$ >&2; exec ${cmd.join(' ')}`]

    const exec = await container.exec({
      Cmd: wrappedCmd,
      AttachStdout: true,
      AttachStderr: true,
      Tty: false,            // MUST be false -- Tty: true breaks demuxStream (Research finding #3)
      WorkingDir: '/app',
    })

    // hijack: true returns a stream.Duplex (Research finding #10)
    const stream = await exec.start({ hijack: true, stdin: false })

    const stdoutPass = new PassThrough()
    const stderrPass = new PassThrough()
    // docker.modem.demuxStream splits the multiplexed stream into stdout/stderr (Research finding #9)
    this.docker.modem.demuxStream(stream, stdoutPass, stderrPass)

    let execPid: number | null = null
    let stderrBuffer = ''
    let timedOut = false

    // Push-based queue bridging Node.js streams to the async generator
    const chunks: ExecChunk[] = []
    let wakeup: (() => void) | null = null
    let streamDone = false
    let streamError: Error | null = null

    const enqueue = (chunk: ExecChunk) => {
      chunks.push(chunk)
      if (wakeup) {
        wakeup()
        wakeup = null
      }
    }

    const markDone = () => {
      streamDone = true
      if (wakeup) {
        wakeup()
        wakeup = null
      }
    }

    stdoutPass.on('data', (d: Buffer) => {
      enqueue({ stream: 'stdout', data: d.toString() })
    })

    stderrPass.on('data', (d: Buffer) => {
      const text = d.toString()

      if (execPid === null) {
        // First stderr output contains the PID line from `echo $$ >&2`
        // Buffer until we find the newline (Research finding: PID may arrive in chunks)
        stderrBuffer += text
        const nl = stderrBuffer.indexOf('\n')
        if (nl !== -1) {
          execPid = parseInt(stderrBuffer.slice(0, nl).trim(), 10)
          const rest = stderrBuffer.slice(nl + 1)
          if (rest) {
            enqueue({ stream: 'stderr', data: rest })
          }
        }
      } else {
        enqueue({ stream: 'stderr', data: text })
      }
    })

    // 'end' fires on the raw exec stream, NOT on PassThrough outputs (Research finding #8)
    stream.on('end', markDone)
    stream.on('error', (e: Error) => {
      streamError = e
      markDone()
    })

    // Timeout: kill the exec process (not the container) via a second exec
    const timer = setTimeout(async () => {
      timedOut = true
      if (execPid !== null) {
        try {
          const killExec = await container.exec({
            Cmd: ['bash', '-c', `kill -9 ${execPid} 2>/dev/null`],
            AttachStdout: false,
            AttachStderr: false,
            Tty: false,
          })
          // Detach: true so it doesn't wait for output (Research finding #7)
          await killExec.start({ hijack: false, Detach: true })
        } catch {
          // Process may have already exited (Research finding: race condition is benign)
        }
      }
      markDone()
    }, timeoutMs)

    try {
      while (true) {
        if (chunks.length === 0 && !streamDone) {
          await new Promise<void>(resolve => {
            wakeup = resolve
          })
        }
        if (chunks.length > 0) {
          yield chunks.shift()!
        } else if (streamDone) {
          break
        }
      }
    } finally {
      clearTimeout(timer)
      stdoutPass.destroy()
      stderrPass.destroy()
    }

    if (timedOut) {
      throw new TimeoutError()
    }
    if (streamError) {
      throw streamError
    }
  }
}

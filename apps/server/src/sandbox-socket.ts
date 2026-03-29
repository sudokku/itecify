import { Server } from 'socket.io'
import Docker from 'dockerode'
import { ServerToClientEvents, ClientToServerEvents, SANDBOX } from '@itecify/shared'
import { ContainerPool, CodeExecutor } from './sandbox'
import type { SandboxLanguage } from './sandbox'

interface SessionEntry {
  containerId: string
  language: SandboxLanguage
  bashStream: NodeJS.ReadWriteStream | null
  version: number
  timeoutHandle?: ReturnType<typeof setTimeout>
}

const sessions = new Map<string, SessionEntry>()

/**
 * Start a persistent bash session in a container.
 * Tty: true merges stdout+stderr — do NOT use demuxStream.
 */
async function startBashSession(
  container: Docker.Container,
  onOutput: (data: string) => void
): Promise<NodeJS.ReadWriteStream> {
  const exec = await container.exec({
    Cmd: ['bash'],
    AttachStdin: true,
    AttachStdout: true,
    AttachStderr: true,
    Tty: true,
  })
  const stream = await exec.start({ hijack: true, stdin: true })
  stream.on('data', (chunk: Buffer) => onOutput(chunk.toString()))
  stream.on('error', () => {}) // suppress — stream will end on container destroy
  // dockerode hijacked sockets may stay paused after handshake; force flowing mode
  // so 'data' events actually fire (without this, output is silently dropped).
  stream.resume()
  // Disable TTY echo so bash doesn't echo commands back into the output stream.
  // Without this the sentinel string appears in the echoed command and trips the
  // sentinel detection logic before the actual execution completes.
  stream.write('stty -echo\n')
  return stream as unknown as NodeJS.ReadWriteStream
}

export function registerSandboxSocket(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  pool: ContainerPool,
  docker: Docker
): void {
  const executor = new CodeExecutor(docker)

  io.on('connection', (socket) => {
    // -----------------------------------------------------------------------
    // sandbox:run — acquire container, write files, execute via bash session
    //
    // The entrypoint runs inside the persistent bash session so that
    // terminal:input (including Ctrl+C / \x03) reaches the foreground process.
    // Completion is detected via a sentinel echoed after the command exits.
    // -----------------------------------------------------------------------
    socket.on('sandbox:run', async (projectId, files, entrypoint, language) => {
      const room = `project:${projectId}`
      await socket.join(room)

      // Replace semantics: tear down any existing session for this project
      const existing = sessions.get(projectId)
      if (existing) {
        clearTimeout(existing.timeoutHandle)
        io.to(room).emit('sandbox:status', projectId, 'stopped')
        if (existing.bashStream) {
          existing.bashStream.end()
        }
        pool.release(existing.containerId, existing.language)
        sessions.delete(projectId)
      }

      io.to(room).emit('sandbox:status', projectId, 'creating')

      let containerId: string
      try {
        containerId = await pool.acquire(language)
      } catch (err) {
        io.to(room).emit('sandbox:error', projectId, (err as Error).message)
        return
      }

      const version = Date.now()
      const sentinel = `__DONE_${version}__`
      const entry: SessionEntry = { containerId, language, bashStream: null, version }
      sessions.set(projectId, entry)

      const container = docker.getContainer(containerId)

      try {
        await executor.writeFiles(container, files)

        // Start persistent bash session. Output is forwarded to the room,
        // with the sentinel stripped and used to detect natural completion.
        const bashStream = await startBashSession(container, (data) => {
          if (data.includes(sentinel)) {
            const cleaned = data.replace(sentinel, '').replace(/\r?\n$/, '')
            if (cleaned) io.to(room).emit('terminal:output', cleaned)
            // Natural completion — only act if this session is still current
            if (sessions.get(projectId)?.version === version) {
              clearTimeout(entry.timeoutHandle)
              io.to(room).emit('sandbox:status', projectId, 'idle')
            }
          } else {
            io.to(room).emit('terminal:output', data)
          }
        })
        entry.bashStream = bashStream

        io.to(room).emit('sandbox:status', projectId, 'running')

        // Run the entrypoint inside the bash session so Ctrl+C works.
        // The sentinel is echoed after the command exits (any exit code).
        const cmd = language === 'node' ? `tsx ${entrypoint}` : `python3 ${entrypoint}`
        bashStream.write(`${cmd}; echo '${sentinel}'\n`)

        // Timeout: send SIGINT after 30s if the session is still active
        entry.timeoutHandle = setTimeout(() => {
          const current = sessions.get(projectId)
          if (current?.version !== version) return
          current.bashStream?.write('\x03') // SIGINT to foreground process
          io.to(room).emit('sandbox:error', projectId, 'Execution timed out after 30s')
          io.to(room).emit('sandbox:status', projectId, 'idle')
        }, SANDBOX.EXEC_TIMEOUT_MS)
      } catch (err) {
        io.to(room).emit('sandbox:error', projectId, (err as Error).message)
        io.to(room).emit('sandbox:status', projectId, 'error')
      }
    })

    // -----------------------------------------------------------------------
    // sandbox:stop — release container and tear down bash session
    // -----------------------------------------------------------------------
    socket.on('sandbox:stop', (projectId) => {
      const entry = sessions.get(projectId)
      if (!entry) return

      clearTimeout(entry.timeoutHandle)
      const room = `project:${projectId}`
      entry.bashStream?.end()
      pool.release(entry.containerId, entry.language)
      sessions.delete(projectId)
      io.to(room).emit('sandbox:status', projectId, 'stopped')
    })

    // -----------------------------------------------------------------------
    // terminal:input — any room member can send keystrokes to bash session
    // -----------------------------------------------------------------------
    socket.on('terminal:input', (data) => {
      for (const room of socket.rooms) {
        if (room.startsWith('project:')) {
          const projectId = room.slice('project:'.length)
          const entry = sessions.get(projectId)
          if (entry?.bashStream) {
            entry.bashStream.write(data)
          }
        }
      }
    })

    // -----------------------------------------------------------------------
    // terminal:resize — no-op for now (resize requires exec inspect)
    // -----------------------------------------------------------------------
    socket.on('terminal:resize', (cols, rows) => {
      console.log('[sandbox-socket] terminal:resize', cols, rows, '(not implemented)')
    })

    // -----------------------------------------------------------------------
    // disconnect — release container after 5s if room is empty
    // -----------------------------------------------------------------------
    socket.on('disconnect', () => {
      const rooms = Array.from(socket.rooms)

      for (const room of rooms) {
        if (!room.startsWith('project:')) continue

        const projectId = room.slice('project:'.length)

        setTimeout(() => {
          // Check if room still has members (other tabs still connected)
          const roomMembers = io.sockets.adapter.rooms.get(room)
          if (roomMembers && roomMembers.size > 0) return

          const entry = sessions.get(projectId)
          if (!entry) return

          entry.bashStream?.end()
          pool.release(entry.containerId, entry.language)
          sessions.delete(projectId)
        }, 5000)
      }
    })
  })
}

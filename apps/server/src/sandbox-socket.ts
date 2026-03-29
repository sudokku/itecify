import { Server } from 'socket.io'
import Docker from 'dockerode'
import { ServerToClientEvents, ClientToServerEvents, SANDBOX } from '@itecify/shared'
import { ContainerPool, CodeExecutor, TimeoutError } from './sandbox'
import type { SandboxLanguage } from './sandbox'

interface SessionEntry {
  containerId: string
  language: SandboxLanguage
  bashStream: NodeJS.ReadWriteStream | null
  version: number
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
    // sandbox:run — acquire container, write files, execute, stream output
    // -----------------------------------------------------------------------
    socket.on('sandbox:run', async (projectId, files, entrypoint, language) => {
      const room = `project:${projectId}`
      await socket.join(room)

      // Replace semantics: tear down any existing session for this project
      const existing = sessions.get(projectId)
      if (existing) {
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
      const entry: SessionEntry = { containerId, language, bashStream: null, version }
      sessions.set(projectId, entry)

      const container = docker.getContainer(containerId)

      try {
        await executor.writeFiles(container, files)

        // Start persistent bash session and wire its output to the room
        const bashStream = await startBashSession(container, (data) => {
          io.to(room).emit('terminal:output', data)
        })
        entry.bashStream = bashStream

        io.to(room).emit('sandbox:status', projectId, 'running')

        // Execute the entrypoint
        const cmd = language === 'node' ? ['tsx', entrypoint] : ['python3', entrypoint]

        for await (const chunk of executor.executeWithTimeout(container, cmd, SANDBOX.EXEC_TIMEOUT_MS)) {
          // Version guard: if a new sandbox:run replaced this session, stop streaming
          if (sessions.get(projectId)?.version !== version) {
            break
          }
          io.to(room).emit('terminal:output', chunk.data)
        }

        // Only emit idle if this session is still current
        if (sessions.get(projectId)?.version === version) {
          io.to(room).emit('sandbox:status', projectId, 'idle')
        }
      } catch (err) {
        if (err instanceof TimeoutError) {
          io.to(room).emit('sandbox:error', projectId, 'Execution timed out after 30s')
          io.to(room).emit('sandbox:status', projectId, 'idle')
        } else {
          io.to(room).emit('sandbox:error', projectId, (err as Error).message)
          io.to(room).emit('sandbox:status', projectId, 'error')
        }
      }
    })

    // -----------------------------------------------------------------------
    // sandbox:stop — release container and tear down bash session
    // -----------------------------------------------------------------------
    socket.on('sandbox:stop', (projectId) => {
      const entry = sessions.get(projectId)
      if (!entry) return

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

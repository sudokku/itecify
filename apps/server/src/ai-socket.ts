import crypto from 'crypto'
import { Server } from 'socket.io'
import type { ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'
import type { PeerManager } from '@itecify/ai-peer'

/**
 * triggerSuggestion — fire-and-forget AI suggestion pipeline.
 *
 * Emits ai:status events to the project room in order:
 *   thinking -> streaming -> done (or error)
 *
 * Returns the suggestionId immediately so callers (Socket.io handler and
 * HTTP route) can return it without waiting for the stream to finish.
 */
export async function triggerSuggestion(
  projectId: string,
  prompt: string,
  fileKey: string,
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  peerManager: PeerManager,
  model?: string,
): Promise<string> {
  const suggestionId = crypto.randomUUID()

  io.to(projectId).emit('ai:status', projectId, 'thinking')

  // Fire-and-forget: pipeline runs in background, caller gets suggestionId immediately
  ;(async () => {
    try {
      const peer = await peerManager.getOrCreate(projectId)
      io.to(projectId).emit('ai:status', projectId, 'streaming')
      await peer.streamSuggestion(suggestionId, prompt, fileKey, model)
      io.to(projectId).emit('ai:status', projectId, 'done')
    } catch (err) {
      console.error(`[ai-socket] triggerSuggestion error for ${projectId}:`, err)
      io.to(projectId).emit('ai:status', projectId, 'error')
    }
  })().catch(() => {})

  return suggestionId
}

/**
 * registerAISocket — wire ai:suggest Socket.io handler onto the io server.
 *
 * Follows the same structural pattern as registerSandboxSocket (D-12).
 * The socket joins the projectId room so it receives ai:status broadcasts.
 */
export function registerAISocket(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  peerManager: PeerManager,
): void {
  io.on('connection', (socket) => {
    socket.on('ai:suggest', async (payload) => {
      const { projectId, prompt, fileKey } = payload

      // Join the AI room so this client receives ai:status events
      await socket.join(projectId)

      try {
        const suggestionId = await triggerSuggestion(projectId, prompt, fileKey, io, peerManager)
        console.log(`[ai-socket] ai:suggest triggered: project=${projectId} suggestion=${suggestionId}`)
      } catch (err) {
        console.error(`[ai-socket] ai:suggest handler error:`, err)
      }
    })

    socket.on('ai:abort', ({ projectId, suggestionId }) => {
      // Use getExisting — never await getOrCreate here, as that promise may be
      // the same hanging connection that the user is trying to cancel.
      const peerPromise = peerManager.getExisting(projectId)
      if (peerPromise) {
        peerPromise
          .then((peer) => {
            peer.cancelStream()
            io.to(projectId).emit('ai:status', projectId, 'done')
            console.log(`[ai-socket] ai:abort: project=${projectId} suggestion=${suggestionId}`)
          })
          .catch((err) => {
            console.error('[ai-socket] ai:abort error:', err)
          })
      } else {
        // No peer yet — still unblock the UI
        io.to(projectId).emit('ai:status', projectId, 'done')
      }
    })
  })
}

import { Router } from 'express'
import { Server } from 'socket.io'
import type { AIProviderStatus, ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'
import type { PeerManager } from '@itecify/ai-peer'
import { triggerSuggestion } from '../ai-socket'

export function createAIRouter(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  peerManager: PeerManager,
): Router {
  const aiRouter = Router()

  aiRouter.get('/status', (_req, res) => {
    const openrouterStatus: AIProviderStatus =
      process.env.OPENROUTER_API_KEY?.trim() ? 'available' : 'unavailable'
    res.json({ providers: { openrouter: openrouterStatus } })
  })

  aiRouter.post('/suggest', async (req, res) => {
    const { projectId, prompt, fileKey, model } = req.body as {
      projectId: string
      prompt: string
      fileKey: string
      model?: string
    }

    if (!projectId || !prompt) {
      res.status(400).json({ error: 'Missing required fields: projectId, prompt' })
      return
    }

    try {
      const suggestionId = await triggerSuggestion(projectId, prompt, fileKey, io, peerManager, model)
      res.json({ suggestionId })
    } catch (err) {
      console.error('[ai.router] POST /suggest error:', err)
      res.status(500).json({ error: 'Failed to trigger suggestion' })
    }
  })

  aiRouter.post('/accept', async (req, res) => {
    const { projectId, suggestionId } = req.body as {
      projectId: string
      suggestionId: string
    }

    if (!projectId || !suggestionId) {
      res.status(400).json({ error: 'Missing required fields: projectId, suggestionId' })
      return
    }

    try {
      const peer = await peerManager.getOrCreate(projectId)
      peer.acceptSuggestion(suggestionId)
      res.json({ status: 'accepted', suggestionId })
    } catch (err) {
      console.error('[ai.router] POST /accept error:', err)
      res.status(500).json({ error: 'Failed to accept suggestion' })
    }
  })

  aiRouter.post('/reject', async (req, res) => {
    const { projectId, suggestionId } = req.body as {
      projectId: string
      suggestionId: string
    }

    if (!projectId || !suggestionId) {
      res.status(400).json({ error: 'Missing required fields: projectId, suggestionId' })
      return
    }

    try {
      const peer = await peerManager.getOrCreate(projectId)
      peer.rejectSuggestion(suggestionId)
      res.json({ status: 'rejected', suggestionId })
    } catch (err) {
      console.error('[ai.router] POST /reject error:', err)
      res.status(500).json({ error: 'Failed to reject suggestion' })
    }
  })

  return aiRouter
}

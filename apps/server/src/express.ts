import { config } from 'dotenv'
import { resolve } from 'path'

// Load root .env so AUTH_SECRET, ANTHROPIC_API_KEY, etc. are available
config({ path: resolve(__dirname, '../../../.env') })

import express from 'express'
import cors from 'cors'
import { createServer } from 'http'
import { Server } from 'socket.io'
import Docker from 'dockerode'
import { SignJWT } from 'jose'
import { ServerToClientEvents, ClientToServerEvents, PORTS } from '@itecify/shared'
import { PeerManager } from '@itecify/ai-peer'
import { ContainerPool } from './sandbox'
import { registerSandboxSocket } from './sandbox-socket'
import { registerAISocket } from './ai-socket'
import { createAIRouter } from './routes/ai.router'

const app = express()
app.use(cors({ origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000' }))
app.use(express.json())

const httpServer = createServer(app)

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    methods: ['GET', 'POST'],
  },
})

const docker = new Docker()
const pool = new ContainerPool(docker)

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', pool: pool.stats })
})

registerSandboxSocket(io, pool, docker)

async function start(): Promise<void> {
  // Generate service JWT for AI peer connections to Hocuspocus (per D-04)
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET!)
  const serviceJwt = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('ai-service')
    .sign(secret)

  const peerManager = new PeerManager(serviceJwt)

  // Wire AI routes and Socket.io handler (must happen after peerManager creation)
  app.use('/api/ai', createAIRouter(io, peerManager))
  registerAISocket(io, peerManager)

  // Error handler must be registered after all routes
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[express] Unhandled error:', err.message)
    res.status(500).json({ error: err.message })
  })

  await pool.sweep()
  await pool.warmup()
  httpServer.listen(PORTS.EXPRESS, () =>
    console.log(`[express] listening on port ${PORTS.EXPRESS}`)
  )

  // Shutdown handler has access to peerManager for full cleanup
  const shutdown = async (): Promise<void> => {
    console.log('[express] Shutting down...')
    await peerManager.destroyAll()
    await pool.drain()
    httpServer.close()
    process.exit(0)
  }

  process.on('SIGINT', () => { shutdown().catch(console.error) })
  process.on('SIGTERM', () => { shutdown().catch(console.error) })
}

start().catch(console.error)

import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'
import Docker from 'dockerode'
import { ServerToClientEvents, ClientToServerEvents, PORTS } from '@itecify/shared'
import { ContainerPool } from './sandbox'
import { registerSandboxSocket } from './sandbox-socket'
import { aiRouter } from './routes/ai.router'

const app = express()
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

app.use('/api/ai', aiRouter)

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[express] Unhandled error:', err.message)
  res.status(500).json({ error: err.message })
})

async function start(): Promise<void> {
  await pool.sweep()
  await pool.warmup()
  httpServer.listen(PORTS.EXPRESS, () =>
    console.log(`[express] listening on port ${PORTS.EXPRESS}`)
  )
}

const shutdown = async (): Promise<void> => {
  console.log('[express] Shutting down...')
  await pool.drain()
  httpServer.close()
  process.exit(0)
}

process.on('SIGINT', () => { shutdown().catch(console.error) })
process.on('SIGTERM', () => { shutdown().catch(console.error) })

start().catch(console.error)

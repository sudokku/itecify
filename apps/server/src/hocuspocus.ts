import { mkdirSync } from 'fs'
import { dirname, resolve } from 'path'
import { URL } from 'url'
import { Server } from '@hocuspocus/server'
import { SQLite } from '@hocuspocus/extension-sqlite'
import { jwtVerify } from 'jose'
import { YDOC_KEYS, PORTS } from '@itecify/shared'

const DB_PATH = resolve(
  process.env.HOCUSPOCUS_DB_PATH ?? 'data/hocuspocus.db'
)

// Auto-create data directory — zero manual setup for new developers
mkdirSync(dirname(DB_PATH), { recursive: true })

const server = new Server({
  port: PORTS.HOCUSPOCUS, // 3001
  debounce: 2000, // 2s debounce within the 2-5s locked range
  maxDebounce: 10000, // never defer more than 10s

  extensions: [new SQLite({ database: DB_PATH })],

  async onUpgrade({ request, socket }) {
    // Extract token from ?token= query param or Authorization: Bearer header
    let token: string | null = null

    try {
      const url = new URL(request.url ?? '', `http://${request.headers.host}`)
      token = url.searchParams.get('token')
    } catch {
      // malformed URL — token stays null
    }

    if (!token) {
      const authHeader = request.headers.authorization
      if (authHeader?.startsWith('Bearer ')) {
        token = authHeader.slice(7)
      }
    }

    if (!token) {
      console.log('[hocuspocus] Upgrade rejected: no token')
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
      socket.destroy()
      throw undefined // falsy — Hocuspocus suppresses default handleUpgrade
    }

    try {
      const secret = new TextEncoder().encode(process.env.AUTH_SECRET!)
      await jwtVerify(token, secret, { algorithms: ['HS256'] })
      // Valid — return normally, Hocuspocus proceeds with WS handshake
    } catch {
      console.log('[hocuspocus] Upgrade rejected: invalid/expired JWT')
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
      socket.destroy()
      throw undefined // falsy — suppress handleUpgrade
    }
  },

  async onAuthenticate(data) {
    const { token, documentName } = data

    if (!token) {
      console.log(`[hocuspocus] Auth rejected: no token | room=${documentName}`)
      throw new Error('Unauthorized') // triggers close code 4401
    }

    try {
      const secret = new TextEncoder().encode(process.env.AUTH_SECRET!)
      const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] })
      const userId = payload.sub as string

      console.log(`[hocuspocus] Auth OK: userId=${userId} room=${documentName}`)
      return { userId } // merged into data.context for downstream hooks
    } catch {
      console.log(
        `[hocuspocus] Auth rejected: invalid/expired JWT | room=${documentName}`
      )
      throw new Error('Unauthorized') // triggers close code 4401
    }
  },

  async onLoadDocument(data) {
    const { document, documentName } = data

    // Only seed if this is a brand-new room (no persisted data from SQLite)
    if (document.isEmpty(YDOC_KEYS.FILES)) {
      console.log(`[hocuspocus] Seeding new room: ${documentName}`)

      document.getMap(YDOC_KEYS.FILES) // Y.Map<Y.Text>
      document.getArray(YDOC_KEYS.FILE_TREE) // Y.Array<FileNode>
      document.getMap(YDOC_KEYS.AI_SUGGESTIONS) // Y.Map<AISuggestion>

      const metadata = document.getMap(YDOC_KEYS.METADATA)
      metadata.set('createdAt', Date.now())
    }
  },

  async onConnect(data) {
    console.log(`[hocuspocus] Connect: room=${data.documentName}`)
  },

  async onDisconnect(data) {
    console.log(`[hocuspocus] Disconnect: room=${data.documentName}`)
  },
})

server.listen()

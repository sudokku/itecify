import { createServer } from 'http'

const PORT = process.env.HOCUSPOCUS_PORT ?? 3001

createServer().listen(Number(PORT), () =>
  console.log(`Hocuspocus stub: port ${PORT}`)
)

import { createServer } from 'http'

const PORT = process.env.EXPRESS_PORT ?? 3002

createServer().listen(Number(PORT), () =>
  console.log(`Express stub: port ${PORT}`)
)

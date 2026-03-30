import { Router } from 'express'
import type { AIProviderStatus } from '@itecify/shared'

const aiRouter = Router()

aiRouter.get('/status', (_req, res) => {
  const claudeStatus: AIProviderStatus =
    process.env.ANTHROPIC_API_KEY?.trim() ? 'available' : 'unavailable'
  res.json({ providers: { claude: claudeStatus } })
})

export { aiRouter }

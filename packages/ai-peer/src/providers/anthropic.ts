import Anthropic, { RateLimitError, InternalServerError } from '@anthropic-ai/sdk'
import type { AIModel } from '@itecify/shared'

export class AIProviderError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly retryable: boolean,
  ) {
    super(message)
    this.name = 'AIProviderError'
  }
}

export class AnthropicProvider {
  private client: Anthropic

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey })
  }

  async *generate(
    prompt: string,
    model: AIModel = 'claude-sonnet-4-6',
    systemPrompt = 'Respond with code only. No markdown fences. No explanation.',
    signal?: AbortSignal,
  ): AsyncGenerator<string> {
    const stream = this.client.messages.stream({
      model,
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: 'user', content: prompt }],
      signal,
    })

    try {
      for await (const event of stream) {
        if (
          event.type === 'content_block_delta' &&
          event.delta.type === 'text_delta'
        ) {
          yield event.delta.text
        }
      }
    } catch (err) {
      if (err instanceof Anthropic.APIUserAbortError) {
        return // clean cancellation — caller already flushed Y.Map
      }
      if (err instanceof RateLimitError) {
        throw new AIProviderError('Rate limited', 429, true)
      }
      if (err instanceof InternalServerError && err.status === 529) {
        throw new AIProviderError('API overloaded', 529, true)
      }
      if (err instanceof InternalServerError) {
        throw new AIProviderError(err.message, err.status ?? 500, false)
      }
      throw err
    }
  }
}

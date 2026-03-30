import OpenAI from 'openai'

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

export class OpenRouterProvider {
  private client: OpenAI

  constructor(apiKey: string) {
    if (!apiKey) {
      console.error('[openrouter] ERROR: API key is empty or undefined')
    } else {
      console.log(`[openrouter] Initialized with key ...${apiKey.slice(-4)}`)
    }
    this.client = new OpenAI({
      baseURL: 'https://openrouter.ai/api/v1',
      apiKey,
      defaultHeaders: {
        'HTTP-Referer': 'https://itecify.dev',
        'X-Title': 'iTECify',
      },
    })
  }

  async *generate(
    prompt: string,
    model = 'openrouter/free',
    systemPrompt = 'You are a helpful AI coding assistant.',
    signal?: AbortSignal,
  ): AsyncGenerator<string> {
    console.log(`[openrouter] → generate() model=${model}`)
    console.log(`[openrouter]   prompt: ${prompt.slice(0, 200)}${prompt.length > 200 ? '…' : ''}`)

    const stream = await this.client.chat.completions.create(
      {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
        stream: true,
      },
      { signal },
    )

    let tokenCount = 0
    try {
      for await (const chunk of stream) {
        const token = chunk.choices[0]?.delta?.content
        if (token) {
          tokenCount++
          if (tokenCount <= 3 || tokenCount % 50 === 0) {
            console.log(`[openrouter]   token #${tokenCount}: ${JSON.stringify(token)}`)
          }
          yield token
        }
      }
      console.log(`[openrouter] ✓ stream complete — ${tokenCount} tokens`)
    } catch (err: unknown) {
      console.error(`[openrouter] ✗ stream error after ${tokenCount} tokens:`, err)
      if (err instanceof OpenAI.APIUserAbortError) {
        console.log('[openrouter]   (user aborted)')
        return
      }
      const status = (err as { status?: number }).status ?? 0
      if (status === 429) throw new AIProviderError('Rate limited', 429, true)
      if (status === 529) throw new AIProviderError('API overloaded', 529, true)
      throw err
    }
  }
}

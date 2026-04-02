import * as Y from 'yjs'
import { HocuspocusProvider } from '@hocuspocus/provider'
import { YDOC_KEYS, PORTS, AI_PEER } from '@itecify/shared'
import type { AISuggestion } from '@itecify/shared'
import { OpenRouterProvider } from './providers/openrouter'

const CONNECT_TIMEOUT_MS = 10_000

function friendlyErrorMessage(err: unknown): string {
  if (!(err instanceof Error)) return `Error: ${String(err)}`

  const e = err as Error & { status?: number; error?: { metadata?: { raw?: string }; message?: string } }

  // OpenRouter upstream rate limit — extract the readable part from metadata.raw
  if (e.status === 429) {
    const raw = e.error?.metadata?.raw
    if (raw && typeof raw === 'string') {
      // "model-id:free is temporarily rate-limited upstream. Please retry shortly..."
      const match = raw.match(/^(.+?)\.\s*Please retry/)
      if (match) return `⏳ ${match[1].trim()}. Try again in a moment.`
    }
    return '⏳ Rate limited. Please wait a moment and try again.'
  }

  // OpenRouter account rate limit
  if (e.message?.includes('too-many-requests')) {
    return '⏳ Too many requests. Wait a few seconds and try again.'
  }

  // Provider timeout
  if (e.message?.includes('timed out')) {
    return '⌛ The model took too long to respond. Try again or switch models.'
  }

  // No endpoints / model not found
  if (e.status === 404) {
    return '❌ Model unavailable. Try switching to a different model.'
  }

  return `❌ ${e.message ?? 'Something went wrong.'}`
}

export class AIPeer {
  private _destroyed = false
  private _activeSuggestionId: string | null = null
  private _activeController: AbortController | null = null

  private constructor(
    private readonly projectId: string,
    private readonly provider: HocuspocusProvider,
    private readonly ydoc: Y.Doc,
  ) {}

  static connect(projectId: string, serviceJwt: string): Promise<AIPeer> {
    return new Promise<AIPeer>((resolve, reject) => {
      console.log(`[ai-peer] connect() → room=${projectId}`)
      const ydoc = new Y.Doc()
      let settled = false

      const settle = (fn: () => void) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        fn()
      }

      // provider is declared before timer so the timeout closure can call provider.destroy()
      let provider: HocuspocusProvider

      const timer = setTimeout(() => {
        settle(() => {
          console.error(`[ai-peer] connection timeout for room=${projectId}`)
          provider?.destroy()
          reject(new Error(`AIPeer connection timeout for room ${projectId} — is Hocuspocus running on port ${PORTS.HOCUSPOCUS}?`))
        })
      }, CONNECT_TIMEOUT_MS)

      provider = new HocuspocusProvider({
        url: `ws://localhost:${PORTS.HOCUSPOCUS}`,
        name: projectId,
        token: serviceJwt,
        document: ydoc,
        onOpen() {
          console.log(`[ai-peer] WebSocket open for room=${projectId}`)
        },
        onConnect() {
          console.log(`[ai-peer] Hocuspocus connected for room=${projectId}`)
        },
        onAuthenticated() {
          console.log(`[ai-peer] authenticated for room=${projectId}`)
        },
        onAuthenticationFailed({ reason }: { reason: string }) {
          console.error(`[ai-peer] auth failed for room=${projectId}: ${reason}`)
          settle(() => {
            provider.destroy()
            reject(new Error(`AIPeer auth failed for room ${projectId}`))
          })
        },
        onSynced({ state }: { state: boolean }) {
          console.log(`[ai-peer] onSynced state=${state} room=${projectId}`)
          if (!state) return
          settle(() => {
            if (provider.awareness) {
              provider.awareness.setLocalState({
                name: AI_PEER.NAME,
                color: AI_PEER.COLOR,
                isAI: true,
              })
            }
            console.log(`[ai-peer] ✓ ready room=${projectId}`)
            resolve(new AIPeer(projectId, provider, ydoc))
          })
        },
        onDisconnect() {
          console.log(`[ai-peer] disconnected room=${projectId}`)
        },
      })
    })
  }

  get destroyed(): boolean {
    return this._destroyed
  }

  get awareness() {
    return this.provider.awareness
  }

  get hocuspocusProvider(): HocuspocusProvider {
    return this.provider
  }

  async streamSuggestion(
    suggestionId: string,
    prompt: string,
    fileKey: string,
    model = 'openrouter/free',
  ): Promise<void> {
    console.log(`[ai-peer] streamSuggestion() suggestion=${suggestionId} model=${model} file=${fileKey}`)
    console.log(`[ai-peer]   prompt: ${prompt.slice(0, 200)}${prompt.length > 200 ? '…' : ''}`)

    const suggestionsMap = this.ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)

    const apiKey = process.env.OPENROUTER_API_KEY
    if (!apiKey) {
      console.error('[ai-peer] OPENROUTER_API_KEY is not set!')
    }

    const anthropic = new OpenRouterProvider(apiKey!)
    const controller = new AbortController()

    this._activeSuggestionId = suggestionId
    this._activeController = controller

    // Write initial streaming entry
    this.ydoc.transact(() => {
      suggestionsMap.set(suggestionId, {
        id: suggestionId,
        file: fileKey,
        lineStart: 0,
        lineEnd: 0,
        code: '',
        model,
        timestamp: Date.now(),
        status: 'streaming',
        author: 'ai-service',
      })
    })
    console.log(`[ai-peer] initial Y.Doc entry written for suggestion=${suggestionId}`)

    let accumulatedCode = ''

    try {
      for await (const token of anthropic.generate(prompt, model, undefined, controller.signal)) {
        if (this._destroyed) {
          console.log(`[ai-peer] destroyed mid-stream, breaking`)
          break
        }
        accumulatedCode += token
        this.ydoc.transact(() => {
          const current = suggestionsMap.get(suggestionId)
          if (current) {
            suggestionsMap.set(suggestionId, {
              ...current,
              code: accumulatedCode,
            })
          }
        })
      }

      console.log(`[ai-peer] stream finished — total chars: ${accumulatedCode.length}`)
      console.log(`[ai-peer]   full response: ${accumulatedCode.slice(0, 500)}${accumulatedCode.length > 500 ? '…' : ''}`)

      if (!this._destroyed) {
        this.ydoc.transact(() => {
          const current = suggestionsMap.get(suggestionId)
          if (current) {
            suggestionsMap.set(suggestionId, { ...current, status: 'done' })
          }
        })
        console.log(`[ai-peer] suggestion=${suggestionId} marked done`)
      }
    } catch (err) {
      console.error(`[ai-peer] streamSuggestion error for suggestion=${suggestionId}:`, err)
      if (!this._destroyed) {
        const friendlyError = friendlyErrorMessage(err)
        this.ydoc.transact(() => {
          const current = suggestionsMap.get(suggestionId)
          if (current) {
            suggestionsMap.set(suggestionId, {
              ...current,
              code: accumulatedCode || friendlyError,
              status: 'done',
            })
          }
        })
      }
    } finally {
      this._activeSuggestionId = null
      this._activeController = null
      this._destroyed = false // reset so peer is reusable for future requests
    }
  }

  acceptSuggestion(suggestionId: string): void {
    const suggestionsMap = this.ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)
    const suggestion = suggestionsMap.get(suggestionId)

    if (
      !suggestion ||
      suggestion.status === 'accepted' ||
      suggestion.status === 'rejected'
    ) {
      return
    }

    const filesMap = this.ydoc.getMap<Y.Text>(YDOC_KEYS.FILES)
    const ytext = filesMap.get(suggestion.file)

    if (!ytext) {
      throw new Error(`Target file not found: ${suggestion.file}`)
    }

    // Compute char offset by counting chars in lines before lineStart
    const content = ytext.toString()
    const lines = content.split('\n')
    let charOffset = 0
    for (let i = 0; i < suggestion.lineStart && i < lines.length; i++) {
      charOffset += lines[i].length + 1 // +1 for newline char
    }

    this.ydoc.transact(() => {
      ytext.insert(charOffset, suggestion.code)
      suggestionsMap.set(suggestionId, { ...suggestion, status: 'accepted' })
    })
  }

  rejectSuggestion(suggestionId: string): void {
    const suggestionsMap = this.ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)
    const suggestion = suggestionsMap.get(suggestionId)

    if (
      !suggestion ||
      suggestion.status === 'accepted' ||
      suggestion.status === 'rejected'
    ) {
      return
    }

    this.ydoc.transact(() => {
      suggestionsMap.set(suggestionId, { ...suggestion, status: 'rejected' })
    })
  }

  cancelStream(): void {
    this._destroyed = true
    this._activeController?.abort()

    if (this._activeSuggestionId) {
      const suggestionsMap = this.ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)
      const suggestion = suggestionsMap.get(this._activeSuggestionId)
      if (suggestion && suggestion.status === 'streaming') {
        this.ydoc.transact(() => {
          suggestionsMap.set(this._activeSuggestionId!, {
            ...suggestion,
            status: 'done',
          })
        })
      }
      this._activeSuggestionId = null
    }
  }

  destroy(): void {
    this._destroyed = true

    if (this._activeSuggestionId) {
      const suggestionsMap = this.ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)
      const suggestion = suggestionsMap.get(this._activeSuggestionId)
      if (suggestion && suggestion.status === 'streaming') {
        this.ydoc.transact(() => {
          suggestionsMap.set(this._activeSuggestionId!, {
            ...suggestion,
            status: 'done',
          })
        })
      }
      this._activeSuggestionId = null
    }

    this.provider.destroy()
  }
}

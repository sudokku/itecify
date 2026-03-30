import * as Y from 'yjs'
import { WebSocket } from 'ws'
import {
  HocuspocusProvider,
  HocuspocusProviderWebsocket,
} from '@hocuspocus/provider'
import { YDOC_KEYS, PORTS, AI_PEER } from '@itecify/shared'
import type { AISuggestion } from '@itecify/shared'
import { AnthropicProvider } from './providers/anthropic'
import { generatePrompt } from './prompts'

const CONNECT_TIMEOUT_MS = 10_000

export class AIPeer {
  private _destroyed = false
  private _activeSuggestionId: string | null = null
  private _activeController: AbortController | null = null

  private constructor(
    private readonly projectId: string,
    private readonly provider: HocuspocusProvider,
    private readonly wsProvider: HocuspocusProviderWebsocket,
    private readonly ydoc: Y.Doc,
  ) {}

  static connect(projectId: string, serviceJwt: string): Promise<AIPeer> {
    return new Promise<AIPeer>((resolve, reject) => {
      const ydoc = new Y.Doc()
      let settled = false

      const wsProvider = new HocuspocusProviderWebsocket({
        url: `ws://localhost:${PORTS.HOCUSPOCUS}`,
        WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
      })

      const settle = (fn: () => void) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        fn()
      }

      const timer = setTimeout(() => {
        settle(() => {
          wsProvider.destroy()
          reject(new Error(`AIPeer connection timeout for room ${projectId} — is Hocuspocus running on port ${PORTS.HOCUSPOCUS}?`))
        })
      }, CONNECT_TIMEOUT_MS)

      const provider = new HocuspocusProvider({
        websocketProvider: wsProvider,
        name: projectId,
        token: serviceJwt,
        document: ydoc,
        onSynced() {
          settle(() => {
            if (provider.awareness) {
              provider.awareness.setLocalState({
                name: AI_PEER.NAME,
                color: AI_PEER.COLOR,
                isAI: true,
              })
            }
            resolve(new AIPeer(projectId, provider, wsProvider, ydoc))
          })
        },
        onAuthenticationFailed() {
          settle(() => {
            wsProvider.destroy()
            reject(new Error(`AIPeer auth failed for room ${projectId}`))
          })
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
  ): Promise<void> {
    const suggestionsMap = this.ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)
    const filesMap = this.ydoc.getMap<Y.Text>(YDOC_KEYS.FILES)
    const fileContent = filesMap.get(fileKey)?.toString() ?? ''
    const fullPrompt = generatePrompt(fileContent, prompt)

    const anthropic = new AnthropicProvider(process.env.ANTHROPIC_API_KEY!)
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
        model: 'claude-sonnet-4-6',
        timestamp: Date.now(),
        status: 'streaming',
        author: 'ai-service',
      })
    })

    let accumulatedCode = ''

    try {
      for await (const token of anthropic.generate(fullPrompt, undefined, undefined, controller.signal)) {
        if (this._destroyed) {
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

      if (!this._destroyed) {
        this.ydoc.transact(() => {
          const current = suggestionsMap.get(suggestionId)
          if (current) {
            suggestionsMap.set(suggestionId, { ...current, status: 'done' })
          }
        })
      }
    } catch {
      if (!this._destroyed) {
        this.ydoc.transact(() => {
          const current = suggestionsMap.get(suggestionId)
          if (current) {
            suggestionsMap.set(suggestionId, { ...current, status: 'done' })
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

    // Abort the HTTP request immediately — don't wait for the loop to check the flag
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
    // _destroyed stays true until streamSuggestion's finally block resets it
  }

  destroy(): void {
    this._destroyed = true

    // Flush partial streaming suggestion if active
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
    this.wsProvider.destroy()
  }
}

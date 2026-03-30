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

export class AIPeer {
  private _destroyed = false
  private _activeSuggestionId: string | null = null

  private constructor(
    private readonly projectId: string,
    private readonly provider: HocuspocusProvider,
    private readonly wsProvider: HocuspocusProviderWebsocket,
    private readonly ydoc: Y.Doc,
  ) {}

  static connect(projectId: string, serviceJwt: string): Promise<AIPeer> {
    return new Promise<AIPeer>((resolve, reject) => {
      const ydoc = new Y.Doc()

      const wsProvider = new HocuspocusProviderWebsocket({
        url: `ws://localhost:${PORTS.HOCUSPOCUS}`,
        WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
      })

      const provider = new HocuspocusProvider({
        websocketProvider: wsProvider,
        name: projectId,
        token: serviceJwt,
        document: ydoc,
        onSynced() {
          if (provider.awareness) {
            provider.awareness.setLocalState({
              name: AI_PEER.NAME,
              color: AI_PEER.COLOR,
              isAI: true,
            })
          }
          resolve(new AIPeer(projectId, provider, wsProvider, ydoc))
        },
        onAuthenticationFailed() {
          reject(new Error(`AIPeer auth failed for room ${projectId}`))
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

    this._activeSuggestionId = suggestionId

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
      for await (const token of anthropic.generate(fullPrompt)) {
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

    // Reset _destroyed so the peer can be reused for future requests
    this._destroyed = false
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

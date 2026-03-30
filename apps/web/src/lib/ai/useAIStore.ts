import { create } from 'zustand'
import type { AIModel } from '@itecify/shared'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  status: 'streaming' | 'done' | 'error'
}

interface AIStore {
  selectedModel: AIModel
  setSelectedModel: (model: AIModel) => void
  chatMessages: ChatMessage[]
  addMessage: (msg: ChatMessage) => void
  updateMessage: (id: string, updates: Partial<ChatMessage>) => void
  clearMessages: () => void
}

export const useAIStore = create<AIStore>()((set) => ({
  selectedModel: 'claude-sonnet-4-6',
  setSelectedModel: (model) => set({ selectedModel: model }),
  chatMessages: [],
  addMessage: (msg) => set((s) => ({ chatMessages: [...s.chatMessages, msg] })),
  updateMessage: (id, updates) =>
    set((s) => ({
      chatMessages: s.chatMessages.map((m) =>
        m.id === id ? { ...m, ...updates } : m
      ),
    })),
  clearMessages: () => set({ chatMessages: [] }),
}))

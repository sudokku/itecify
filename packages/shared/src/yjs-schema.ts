import type { AIModel } from './ai-types'

export const YDOC_KEYS = {
  FILES: 'files',
  FILE_TREE: 'fileTree',
  AI_SUGGESTIONS: 'ai-suggestions',
  METADATA: 'metadata',
} as const

export interface AISuggestion {
  id: string
  file: string
  lineStart: number
  lineEnd: number
  code: string
  model: AIModel
  timestamp: number
  status: 'pending' | 'accepted' | 'rejected' | 'streaming' | 'done'
  explanation?: string
  author?: string
  contextHash?: string
}

export interface FileNode {
  id: string
  name: string
  type: 'file' | 'directory'
  parentId: string | null
  path: string
}

export interface AwarenessState {
  name: string
  color: string
  isAI?: boolean
}

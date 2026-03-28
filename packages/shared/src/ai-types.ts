export type AIModel = 'claude-3-5-sonnet' | 'claude-3-haiku' | 'ollama-local'

export type AIProviderStatus = 'available' | 'unavailable' | 'fallback'

export interface AIServiceRequest {
  projectId: string
  file: string
  lineStart: number
  lineEnd: number
  context: string
  model?: AIModel
}

export interface AIServiceResponse {
  suggestionId: string
  code: string
  model: AIModel
  timestamp: number
}

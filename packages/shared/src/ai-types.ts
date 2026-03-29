export type AIModel = 'claude-sonnet-4-6' | 'claude-sonnet-4-20250514' | 'ollama-local'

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

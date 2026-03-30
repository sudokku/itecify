import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { generatePrompt, fixPrompt, explainPrompt } from '../prompts.js'
import { AIProviderError, OpenRouterProvider } from '../providers/openrouter.js'

describe('generatePrompt', () => {
  it('truncates code > 8000 chars to exactly 8000', () => {
    const longCode = 'x'.repeat(10000)
    const result = generatePrompt(longCode, 'some request')
    // Extract code section (between "Code:\n" and "\n\nRequest:")
    const codeSection = result.slice('Code:\n'.length, result.indexOf('\n\nRequest:'))
    assert.equal(codeSection.length, 8000)
  })

  it('preserves short code and request', () => {
    const result = generatePrompt('short', 'req')
    assert.ok(result.includes('short'))
    assert.ok(result.includes('req'))
  })
})

describe('fixPrompt', () => {
  it('includes error output and Fix the code', () => {
    const result = fixPrompt('code', 'some error')
    assert.ok(result.includes('code'))
    assert.ok(result.includes('some error'))
    assert.ok(result.includes('Fix the code'))
  })
})

describe('explainPrompt', () => {
  it('includes selection and Explain', () => {
    const result = explainPrompt('code', 'sel')
    assert.ok(result.includes('code'))
    assert.ok(result.includes('sel'))
    assert.ok(result.includes('Explain'))
  })
})

describe('AIProviderError', () => {
  it('has correct properties for 429 retryable', () => {
    const err = new AIProviderError('Rate limited', 429, true)
    assert.equal(err.name, 'AIProviderError')
    assert.equal(err.statusCode, 429)
    assert.equal(err.retryable, true)
    assert.ok(err instanceof Error)
  })

  it('has retryable false for 500', () => {
    const err = new AIProviderError('Internal error', 500, false)
    assert.equal(err.name, 'AIProviderError')
    assert.equal(err.retryable, false)
  })
})

describe('AnthropicProvider', () => {
  it('constructor does not throw with api key', () => {
    assert.doesNotThrow(() => new OpenRouterProvider('test-key'))
  })
})

export function generatePrompt(code: string, request: string): string {
  const safeCode = code.slice(0, 8000)
  return `Code:\n${safeCode}\n\nRequest: ${request}`
}

export function fixPrompt(code: string, errorOutput: string): string {
  const safeCode = code.slice(0, 8000)
  return `Code:\n${safeCode}\n\nError output:\n${errorOutput}\n\nFix the code.`
}

export function explainPrompt(code: string, selection: string): string {
  const safeCode = code.slice(0, 8000)
  return `Code:\n${safeCode}\n\nExplain this selection:\n${selection}`
}

'use client'

import { useRef, useEffect, useCallback } from 'react'
import Editor, { type Monaco } from '@monaco-editor/react'
import { MonacoBinding } from 'y-monaco'
import type { Awareness } from 'y-protocols/awareness'
import * as Y from 'yjs'
import { YDOC_KEYS } from '@itecify/shared'
import type * as MonacoType from 'monaco-editor'

/**
 * Make a MonacoBinding's destroy() idempotent. y-monaco calls destroy()
 * again from its onWillDispose listener when the model is disposed, causing
 * Y.js to log "Tried to remove event handler that doesn't exist".
 * We patch destroy() once so subsequent calls are no-ops.
 */
function patchBindingDestroy(binding: MonacoBinding) {
  const original = binding.destroy.bind(binding)
  let destroyed = false
  binding.destroy = () => {
    if (destroyed) return
    destroyed = true
    original()
  }
}

interface CollaborativeEditorProps {
  ydoc: Y.Doc
  awareness: Awareness
  activeFilePath: string | null
  viewStateCache: Map<string, MonacoType.editor.ICodeEditorViewState | null>
  getOrCreateModel: (monaco: Monaco, filePath: string, initialValue: string) => MonacoType.editor.ITextModel
}

// Custom Monaco dark theme matching UI-SPEC
const ITECIFY_THEME: MonacoType.editor.IStandaloneThemeData = {
  base: 'vs-dark',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#09090b',
    'editorGutter.background': '#0f0f12',
    'editor.lineHighlightBackground': '#18181b',
    'editor.selectionBackground': '#6366f140',
    'editorCursor.foreground': '#e4e4e7',
  },
}

export default function CollaborativeEditor({
  ydoc,
  awareness,
  activeFilePath,
  viewStateCache,
  getOrCreateModel,
}: CollaborativeEditorProps) {
  const editorRef = useRef<MonacoType.editor.IStandaloneCodeEditor | null>(null)
  const monacoRef = useRef<Monaco | null>(null)
  const bindingRef = useRef<MonacoBinding | null>(null)
  const switchingRef = useRef(false)

  const handleEditorMount = useCallback(
    (editor: MonacoType.editor.IStandaloneCodeEditor, monaco: Monaco) => {
      editorRef.current = editor
      monacoRef.current = monaco

      // Define custom theme
      monaco.editor.defineTheme('itecify-dark', ITECIFY_THEME)
      monaco.editor.setTheme('itecify-dark')
    },
    []
  )

  // Switch binding when activeFilePath changes
  useEffect(() => {
    const editor = editorRef.current
    const monaco = monacoRef.current
    if (!editor || !monaco || !activeFilePath) {
      // No active file — cleanup is handled by the return function below
      return
    }

    if (switchingRef.current) return
    switchingRef.current = true

    try {
      // Save view state of current model before switching
      const currentPath = editor.getModel()?.uri.path.slice(1) // strip leading /
      if (currentPath) {
        viewStateCache.set(currentPath, editor.saveViewState())
      }

      // Destroy old binding
      if (bindingRef.current) {
        bindingRef.current.destroy()
        bindingRef.current = null
      }

      // Ensure Y.Text entry exists in Y.Map("files")
      const filesMap = ydoc.getMap(YDOC_KEYS.FILES)
      if (!filesMap.has(activeFilePath)) {
        ydoc.transact(() => {
          filesMap.set(activeFilePath, new Y.Text())
        })
      }
      const ytext = filesMap.get(activeFilePath) as Y.Text

      // Get or create Monaco model
      const initialValue = ytext.toString()
      const model = getOrCreateModel(monaco, activeFilePath, initialValue)
      editor.setModel(model)

      // Restore view state
      const savedState = viewStateCache.get(activeFilePath)
      if (savedState) editor.restoreViewState(savedState)

      // Create fresh MonacoBinding
      const binding = new MonacoBinding(
        ytext,
        model,
        new Set([editor]),
        awareness
      )
      patchBindingDestroy(binding)
      bindingRef.current = binding
    } finally {
      switchingRef.current = false
    }

    return () => {
      if (bindingRef.current) {
        bindingRef.current.destroy()
        bindingRef.current = null
      }
    }
  }, [activeFilePath, ydoc, awareness, viewStateCache, getOrCreateModel])

  return (
    <>
      {!activeFilePath && (
        <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm h-full absolute inset-0 z-10 bg-background">
          Open a file from the file tree to start editing.
        </div>
      )}
      <Editor
        defaultLanguage="typescript"
        theme="itecify-dark"
        onMount={handleEditorMount}
        options={{
          fontFamily: '"Geist Mono", Menlo, Consolas, monospace',
          fontSize: 13,
          lineHeight: 21,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          padding: { top: 8 },
          automaticLayout: true,
          tabSize: 2,
        }}
      />
    </>
  )
}

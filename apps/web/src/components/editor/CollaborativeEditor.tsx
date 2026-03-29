'use client'

import { useRef, useEffect, useCallback } from 'react'
import Editor, { type Monaco } from '@monaco-editor/react'
import { MonacoBinding } from 'y-monaco'
import type { Awareness } from 'y-protocols/awareness'
import * as Y from 'yjs'
import { YDOC_KEYS } from '@itecify/shared'
import type * as MonacoType from 'monaco-editor'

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
      // No active file — destroy binding if one exists
      if (bindingRef.current) {
        bindingRef.current.destroy()
        bindingRef.current = null
      }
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
      bindingRef.current = new MonacoBinding(
        ytext,
        model,
        new Set([editor]),
        awareness
      )
    } finally {
      switchingRef.current = false
    }

    return () => {
      // Cleanup binding on unmount or path change
      if (bindingRef.current) {
        bindingRef.current.destroy()
        bindingRef.current = null
      }
    }
  }, [activeFilePath, ydoc, awareness, viewStateCache, getOrCreateModel])

  if (!activeFilePath) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm h-full">
        Open a file from the file tree to start editing.
      </div>
    )
  }

  return (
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
  )
}

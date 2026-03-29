'use client'

import { useState, useCallback, useRef } from 'react'
import type * as MonacoType from 'monaco-editor'
import type { Monaco } from '@monaco-editor/react'

export interface Tab {
  nodeId: string
  filePath: string
  fileName: string
}

export function useMonacoTabs() {
  const [openTabs, setOpenTabs] = useState<Tab[]>([])
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null)
  const viewStateCache = useRef<Map<string, MonacoType.editor.ICodeEditorViewState | null>>(new Map())
  const modelCache = useRef<Map<string, MonacoType.editor.ITextModel>>(new Map())

  const openTab = useCallback((filePath: string, fileName: string, nodeId: string) => {
    setOpenTabs(prev => {
      if (prev.some(t => t.filePath === filePath)) return prev
      return [...prev, { nodeId, filePath, fileName }]
    })
    setActiveFilePath(filePath)
  }, [])

  const closeTab = useCallback((filePath: string) => {
    setOpenTabs(prev => {
      const next = prev.filter(t => t.filePath !== filePath)
      return next
    })
    setActiveFilePath(current => {
      if (current !== filePath) return current
      // Switch to the nearest remaining tab
      const tabs = openTabs.filter(t => t.filePath !== filePath)
      if (tabs.length === 0) return null
      const closedIdx = openTabs.findIndex(t => t.filePath === filePath)
      const newIdx = Math.min(closedIdx, tabs.length - 1)
      return tabs[newIdx].filePath
    })
    // Clean up view state for closed tab (but NOT the model — model stays alive for fast re-open)
    viewStateCache.current.delete(filePath)
  }, [openTabs])

  const closeTabByPath = useCallback((filePath: string) => {
    // Used when a file is deleted by another peer — also dispose the model
    setOpenTabs(prev => prev.filter(t => t.filePath !== filePath))
    setActiveFilePath(current => {
      if (current !== filePath) return current
      const tabs = openTabs.filter(t => t.filePath !== filePath)
      if (tabs.length === 0) return null
      const closedIdx = openTabs.findIndex(t => t.filePath === filePath)
      const newIdx = Math.min(closedIdx, tabs.length - 1)
      return tabs[newIdx].filePath
    })
    viewStateCache.current.delete(filePath)
    const model = modelCache.current.get(filePath)
    if (model && !model.isDisposed()) model.dispose()
    modelCache.current.delete(filePath)
  }, [openTabs])

  const renameTab = useCallback((nodeId: string, newPath: string, newFileName: string) => {
    setOpenTabs(prev => {
      const tab = prev.find(t => t.nodeId === nodeId)
      if (!tab || tab.filePath === newPath) return prev
      const oldPath = tab.filePath
      // Migrate view state cache
      const vs = viewStateCache.current.get(oldPath)
      if (vs !== undefined) {
        viewStateCache.current.set(newPath, vs)
        viewStateCache.current.delete(oldPath)
      }
      // Dispose old model (new one will be created on demand)
      const model = modelCache.current.get(oldPath)
      if (model && !model.isDisposed()) model.dispose()
      modelCache.current.delete(oldPath)
      return prev.map(t => t.nodeId === nodeId ? { ...t, filePath: newPath, fileName: newFileName } : t)
    })
    setActiveFilePath(current => {
      // Check if the active tab is the one being renamed
      const tab = openTabs.find(t => t.nodeId === nodeId)
      if (tab && current === tab.filePath) return newPath
      return current
    })
  }, [openTabs])

  const getOrCreateModel = useCallback((
    monaco: Monaco,
    filePath: string,
    initialValue: string
  ): MonacoType.editor.ITextModel => {
    const cached = modelCache.current.get(filePath)
    if (cached && !cached.isDisposed()) return cached

    const uri = monaco.Uri.parse(`file:///${filePath}`)
    let model = monaco.editor.getModel(uri)
    if (!model) {
      model = monaco.editor.createModel(initialValue, undefined, uri)
    }
    modelCache.current.set(filePath, model)
    return model
  }, [])

  return {
    openTabs,
    activeFilePath,
    setActiveFilePath,
    openTab,
    closeTab,
    closeTabByPath,
    renameTab,
    viewStateCache: viewStateCache.current,
    getOrCreateModel,
    modelCache: modelCache.current,
  }
}

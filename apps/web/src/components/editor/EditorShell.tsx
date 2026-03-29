'use client'

import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { toast } from 'sonner'
import * as Y from 'yjs'
import { YDOC_KEYS, type FileNode } from '@itecify/shared'
import { useYjsProvider } from '@/lib/editor/useYjsProvider'
import { useMonacoTabs } from '@/lib/editor/useMonacoTabs'
import { useFileTree } from '@/lib/editor/useFileTree'
import { getColorForIndex } from '@/lib/editor/colors'
import { Button } from '@/components/ui/button'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { EditorCursorStyles } from './EditorCursorStyles'
import CollaborativeEditor from './CollaborativeEditor'
import { FileTree } from './FileTree'
import { TabBar } from './TabBar'
import { PresenceBar } from './PresenceBar'

interface EditorShellProps {
  projectId: string
}

function hashCode(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

export default function EditorShell({ projectId }: EditorShellProps) {
  const { data: session } = useSession()

  const userName = session?.user?.name ?? 'Anonymous'
  const userImage = session?.user?.image ?? undefined

  // Stable color derived from user identity — consistent across sessions
  const userColor = getColorForIndex(
    hashCode(session?.user?.email ?? session?.user?.name ?? 'anon')
  )

  const { ydoc, provider, connected, synced } = useYjsProvider({
    projectId,
    userName,
    userColor,
    userImage,
  })

  const {
    openTabs,
    activeFilePath,
    setActiveFilePath,
    openTab,
    closeTab,
    closeTabByPath,
    viewStateCache,
    getOrCreateModel,
  } = useMonacoTabs()

  const { nodes, addFile, renameFile, deleteFile, duplicateFile } = useFileTree(ydoc)

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  // Handle files deleted by a peer — auto-close their tabs with toast
  useEffect(() => {
    const yFileTree = ydoc.getArray<FileNode>(YDOC_KEYS.FILE_TREE)
    const handler = () => {
      const currentPaths = new Set(yFileTree.toArray().map(n => n.path))
      for (const tab of openTabs) {
        if (!currentPaths.has(tab.filePath)) {
          closeTabByPath(tab.filePath)
          toast.info(`${tab.fileName} was deleted by another user`)
        }
      }
    }
    yFileTree.observe(handler)
    return () => yFileTree.unobserve(handler)
  }, [ydoc, openTabs, closeTabByPath])

  const awareness = provider?.awareness ?? null

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Top Bar */}
      <div className="h-12 flex items-center justify-between px-4 bg-card border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          {/* Sidebar toggle */}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setSidebarCollapsed(prev => !prev)}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </Button>
          <span className="text-base font-semibold truncate">{projectId}</span>
          {!connected && provider && (
            <span className="text-xs text-amber-500">Reconnecting...</span>
          )}
          {connected && !synced && (
            <span className="text-xs text-muted-foreground">Syncing...</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {awareness && (
            <PresenceBar
              awareness={awareness}
              currentUserName={session?.user?.name ?? 'Anonymous'}
            />
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* File Tree Sidebar */}
        <div
          className={`shrink-0 bg-card border-r border-border transition-all duration-200 ease-in-out overflow-hidden ${
            sidebarCollapsed ? 'w-0' : 'w-[240px]'
          }`}
        >
          <FileTree
            nodes={nodes}
            selectedFilePath={activeFilePath}
            onFileSelect={openTab}
            onAddFile={addFile}
            onRenameFile={renameFile}
            onDeleteFile={id => {
              const result = deleteFile(id)
              result.deletedPaths.forEach(p => closeTabByPath(p))
              return result
            }}
            onDuplicateFile={duplicateFile}
          />
        </div>

        {/* Center: Tab Bar + Editor */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <TabBar
            tabs={openTabs}
            activeFilePath={activeFilePath}
            onSelectTab={setActiveFilePath}
            onCloseTab={closeTab}
          />
          <div className="flex-1 overflow-hidden">
            {awareness ? (
              <>
                <EditorCursorStyles awareness={awareness} />
                <CollaborativeEditor
                  ydoc={ydoc}
                  awareness={awareness}
                  activeFilePath={activeFilePath}
                  viewStateCache={viewStateCache}
                  getOrCreateModel={getOrCreateModel}
                />
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm h-full">
                Connecting to collaboration server...
              </div>
            )}
          </div>
        </div>

        {/* Right Panel */}
        <div className="w-[280px] shrink-0 border-l border-border flex flex-col">
          {/* AI Peer half */}
          <div className="flex-1 flex flex-col items-center justify-center border-b border-border">
            <span className="text-sm font-medium text-foreground">AI Peer</span>
            <span className="text-xs text-muted-foreground mt-1">(coming soon)</span>
          </div>
          {/* Terminal half */}
          <div className="flex-1 flex flex-col items-center justify-center">
            <span className="text-sm font-medium text-foreground">Terminal</span>
            <span className="text-xs text-muted-foreground mt-1">(coming soon)</span>
          </div>
        </div>
      </div>
    </div>
  )
}

'use client'

import { useState, useCallback, useEffect } from 'react'
import { ChevronRight, File, Folder, Plus, FolderPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { FileNode } from '@itecify/shared'
import { FileTreeContextMenu } from './FileTreeContextMenu'
import { RenameInput } from './RenameInput'

interface FileTreeProps {
  nodes: FileNode[]
  selectedFilePath: string | null
  onFileSelect: (filePath: string, fileName: string, nodeId: string) => void
  onAddFile: (name: string, parentId: string | null, type: FileNode['type']) => FileNode
  onRenameFile: (id: string, newName: string) => void
  onDeleteFile: (id: string) => { deletedPaths: string[] }
  onDuplicateFile: (id: string) => FileNode | null
}

interface TreeNode extends FileNode {
  children: TreeNode[]
  depth: number
}

function buildTree(nodes: FileNode[], parentId: string | null = null, depth = 0): TreeNode[] {
  const children = nodes
    .filter(n => n.parentId === parentId)
    .sort((a, b) => {
      // Folders first, then alphabetical
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1
      return a.name.localeCompare(b.name)
    })
  return children.map(node => ({
    ...node,
    depth,
    children: buildTree(nodes, node.id, depth + 1),
  }))
}

interface CreatingEntry {
  parentId: string | null
  type: 'file' | 'directory'
}

export function FileTree({
  nodes,
  selectedFilePath,
  onFileSelect,
  onAddFile,
  onRenameFile,
  onDeleteFile,
  onDuplicateFile,
}: FileTreeProps) {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set())
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [creating, setCreating] = useState<CreatingEntry | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<FileNode | null>(null)

  const toggleFolder = useCallback((id: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }, [])

  const handleStartCreate = useCallback(
    (parentId: string | null, type: 'file' | 'directory') => {
      if (parentId) {
        // Ensure parent folder is expanded
        setExpandedFolders(prev => new Set([...prev, parentId]))
      }
      setCreating({ parentId, type })
    },
    []
  )

  const handleConfirmCreate = useCallback(
    (name: string) => {
      if (!creating) return
      onAddFile(name, creating.parentId, creating.type)
      setCreating(null)
    },
    [creating, onAddFile]
  )

  const handleCancelCreate = useCallback(() => {
    setCreating(null)
  }, [])

  const handleConfirmRename = useCallback(
    (id: string, newName: string) => {
      onRenameFile(id, newName)
      setRenamingId(null)
    },
    [onRenameFile]
  )

  const handleCancelRename = useCallback(() => {
    setRenamingId(null)
  }, [])

  const handleConfirmDelete = useCallback(() => {
    if (!deleteTarget) return
    onDeleteFile(deleteTarget.id)
    setDeleteTarget(null)
  }, [deleteTarget, onDeleteFile])

  // Keyboard handler for selected file
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!selectedFilePath) return
      const selectedNode = nodes.find(n => n.path === selectedFilePath)
      if (!selectedNode) return

      if (e.key === 'F2') {
        e.preventDefault()
        setRenamingId(selectedNode.id)
      } else if (e.key === 'Delete' && !renamingId) {
        e.preventDefault()
        setDeleteTarget(selectedNode)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [selectedFilePath, nodes, renamingId])

  const tree = buildTree(nodes)

  const renderNode = (node: TreeNode): React.ReactNode => {
    const isSelected = selectedFilePath === node.path
    const isExpanded = expandedFolders.has(node.id)
    const isRenaming = renamingId === node.id
    const indent = node.depth * 8

    return (
      <div key={node.id}>
        <FileTreeContextMenu
          onNewFile={() => handleStartCreate(node.type === 'directory' ? node.id : node.parentId, 'file')}
          onNewFolder={() => handleStartCreate(node.type === 'directory' ? node.id : node.parentId, 'directory')}
          onRename={() => setRenamingId(node.id)}
          onDelete={() => setDeleteTarget(node)}
          onDuplicate={() => onDuplicateFile(node.id)}
          isFile={node.type === 'file'}
        >
          <div
            className={`flex items-center h-7 pr-2 cursor-pointer text-sm group
              ${isSelected
                ? 'bg-muted text-foreground border-l-2 border-primary'
                : 'hover:bg-muted/50 border-l-2 border-transparent'
              }`}
            style={{ paddingLeft: `${indent + 8}px` }}
            onClick={() => {
              if (node.type === 'directory') {
                toggleFolder(node.id)
              } else {
                onFileSelect(node.path, node.name, node.id)
              }
            }}
          >
            {node.type === 'directory' ? (
              <ChevronRight
                className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform mr-1 ${
                  isExpanded ? 'rotate-90' : ''
                }`}
              />
            ) : (
              <span className="w-4 shrink-0" />
            )}
            {node.type === 'directory' ? (
              <Folder className="h-4 w-4 shrink-0 text-muted-foreground mr-1.5" />
            ) : (
              <File className="h-4 w-4 shrink-0 text-muted-foreground mr-1.5" />
            )}
            {isRenaming ? (
              <RenameInput
                currentName={node.name}
                onConfirm={newName => handleConfirmRename(node.id, newName)}
                onCancel={handleCancelRename}
              />
            ) : (
              <span className="truncate">{node.name}</span>
            )}
          </div>
        </FileTreeContextMenu>

        {/* Render children if expanded */}
        {node.type === 'directory' && isExpanded && (
          <div>
            {node.children.map(child => renderNode(child))}
            {/* Inline create input inside this folder */}
            {creating && creating.parentId === node.id && (
              <div
                className="flex items-center h-7 pr-2"
                style={{ paddingLeft: `${(node.depth + 1) * 8 + 8}px` }}
              >
                {creating.type === 'directory' ? (
                  <Folder className="h-4 w-4 shrink-0 text-muted-foreground mr-1.5" />
                ) : (
                  <File className="h-4 w-4 shrink-0 text-muted-foreground mr-1.5" />
                )}
                <RenameInput
                  currentName=""
                  onConfirm={handleConfirmCreate}
                  onCancel={handleCancelCreate}
                />
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 h-8 shrink-0 border-b border-border">
        <span className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
          FILES
        </span>
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5"
            title="New File"
            onClick={() => handleStartCreate(null, 'file')}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5"
            title="New Folder"
            onClick={() => handleStartCreate(null, 'directory')}
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Tree content */}
      <div className="flex-1 overflow-y-auto py-1">
        {nodes.length === 0 && !creating ? (
          <div className="flex flex-col items-center justify-center h-full gap-1 px-4 text-center">
            <span className="text-sm text-muted-foreground font-medium">No files yet</span>
            <span className="text-xs text-muted-foreground">
              Create your first file to start coding.
            </span>
          </div>
        ) : (
          <>
            {tree.map(node => renderNode(node))}
            {/* Root-level create input */}
            {creating && creating.parentId === null && (
              <div className="flex items-center h-7 pr-2 pl-2">
                {creating.type === 'directory' ? (
                  <Folder className="h-4 w-4 shrink-0 text-muted-foreground mr-1.5" />
                ) : (
                  <File className="h-4 w-4 shrink-0 text-muted-foreground mr-1.5" />
                )}
                <RenameInput
                  currentName=""
                  onConfirm={handleConfirmCreate}
                  onCancel={handleCancelCreate}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Delete confirmation dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget?.name}?</DialogTitle>
            <DialogDescription>
              {deleteTarget?.type === 'file'
                ? `This will permanently remove ${deleteTarget.name} from the project. All collaborators will see it disappear immediately.`
                : `This will permanently remove the folder ${deleteTarget?.name} and all its contents.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep File
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>
              Delete File
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

'use client'

import { useEffect, useState, useCallback } from 'react'
import * as Y from 'yjs'
import { YDOC_KEYS, type FileNode } from '@itecify/shared'

function buildPath(name: string, parentId: string | null, nodes: FileNode[]): string {
  if (!parentId) return name
  const parent = nodes.find(n => n.id === parentId)
  if (!parent) return name
  return `${parent.path}/${name}`
}

export function getDescendantIds(nodeId: string, nodes: FileNode[]): string[] {
  const children = nodes.filter(n => n.parentId === nodeId)
  const ids: string[] = []
  for (const child of children) {
    ids.push(child.id)
    ids.push(...getDescendantIds(child.id, nodes))
  }
  return ids
}

export function useFileTree(ydoc: Y.Doc) {
  const yFileTree = ydoc.getArray<FileNode>(YDOC_KEYS.FILE_TREE)
  const [nodes, setNodes] = useState<FileNode[]>(() => yFileTree.toArray())

  useEffect(() => {
    const handler = () => setNodes(yFileTree.toArray())
    yFileTree.observe(handler)
    // Sync initial state
    setNodes(yFileTree.toArray())
    return () => yFileTree.unobserve(handler)
  }, [yFileTree])

  const addFile = useCallback(
    (name: string, parentId: string | null, type: FileNode['type'] = 'file') => {
      const currentNodes = yFileTree.toArray()
      const path = buildPath(name, parentId, currentNodes)
      const node: FileNode = {
        id: crypto.randomUUID(),
        name,
        type,
        parentId,
        path,
      }
      ydoc.transact(() => {
        yFileTree.push([node])
        if (type === 'file') {
          ydoc.getMap(YDOC_KEYS.FILES).set(path, new Y.Text())
        }
      })
      return node
    },
    [ydoc, yFileTree]
  )

  const renameFile = useCallback(
    (id: string, newName: string) => {
      ydoc.transact(() => {
        const all = yFileTree.toArray()
        const index = all.findIndex(n => n.id === id)
        if (index === -1) return
        const node = all[index]
        const oldPath = node.path
        const newPath = node.parentId
          ? `${all.find(n => n.id === node.parentId)?.path ?? ''}/${newName}`
          : newName
        // Replace node
        yFileTree.delete(index, 1)
        yFileTree.insert(index, [{ ...node, name: newName, path: newPath }])
        // Copy Y.Text content to new path (Y.Text can't be moved — it's destroyed on delete)
        if (node.type === 'file') {
          const filesMap = ydoc.getMap(YDOC_KEYS.FILES)
          const oldText = filesMap.get(oldPath) as Y.Text | undefined
          const newText = new Y.Text()
          if (oldText) {
            newText.insert(0, oldText.toString())
          }
          filesMap.delete(oldPath)
          filesMap.set(newPath, newText)
        }
        // Update descendants' paths if directory
        if (node.type === 'directory') {
          const descIds = getDescendantIds(id, all)
          for (const descId of descIds) {
            const dIdx = yFileTree.toArray().findIndex(n => n.id === descId)
            if (dIdx === -1) continue
            const desc = yFileTree.get(dIdx) as FileNode
            const descNewPath = desc.path.replace(oldPath, newPath)
            // Copy Y.Text content to new path for file descendants
            if (desc.type === 'file') {
              const filesMap = ydoc.getMap(YDOC_KEYS.FILES)
              const oldText = filesMap.get(desc.path) as Y.Text | undefined
              const newText = new Y.Text()
              if (oldText) {
                newText.insert(0, oldText.toString())
              }
              filesMap.delete(desc.path)
              filesMap.set(descNewPath, newText)
            }
            yFileTree.delete(dIdx, 1)
            yFileTree.insert(dIdx, [{ ...desc, path: descNewPath }])
          }
        }
      })
    },
    [ydoc, yFileTree]
  )

  const deleteFile = useCallback(
    (id: string): { deletedPaths: string[] } => {
      const deletedPaths: string[] = []
      ydoc.transact(() => {
        const all = yFileTree.toArray()
        // Collect node + all descendants
        const idsToDelete = [id, ...getDescendantIds(id, all)]
        // Delete in reverse index order to avoid shifting
        const indicesToDelete = idsToDelete
          .map(did => all.findIndex(n => n.id === did))
          .filter(i => i !== -1)
          .sort((a, b) => b - a) // reverse order

        for (const idx of indicesToDelete) {
          const node = all[idx]
          if (node.type === 'file') {
            ydoc.getMap(YDOC_KEYS.FILES).delete(node.path)
            deletedPaths.push(node.path)
          }
          yFileTree.delete(idx, 1)
        }
      })
      return { deletedPaths }
    },
    [ydoc, yFileTree]
  )

  const duplicateFile = useCallback(
    (id: string): FileNode | null => {
      const all = yFileTree.toArray()
      const source = all.find(n => n.id === id)
      if (!source || source.type !== 'file') return null

      // Generate copy name: "foo.ts" -> "foo (copy).ts", "bar" -> "bar (copy)"
      const dotIndex = source.name.lastIndexOf('.')
      const baseName = dotIndex > 0 ? source.name.slice(0, dotIndex) : source.name
      const ext = dotIndex > 0 ? source.name.slice(dotIndex) : ''
      const copyName = `${baseName} (copy)${ext}`
      const copyPath = source.parentId
        ? `${all.find(n => n.id === source.parentId)?.path ?? ''}/${copyName}`
        : copyName

      const newNode: FileNode = {
        id: crypto.randomUUID(),
        name: copyName,
        type: 'file',
        parentId: source.parentId,
        path: copyPath,
      }

      ydoc.transact(() => {
        yFileTree.push([newNode])
        const filesMap = ydoc.getMap(YDOC_KEYS.FILES)
        const sourceText = filesMap.get(source.path) as Y.Text | undefined
        const newText = new Y.Text()
        if (sourceText) {
          newText.insert(0, sourceText.toString())
        }
        filesMap.set(copyPath, newText)
      })

      return newNode
    },
    [ydoc, yFileTree]
  )

  return { nodes, addFile, renameFile, deleteFile, duplicateFile }
}

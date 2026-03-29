import * as Y from 'yjs'
import { YDOC_KEYS } from './yjs-schema'

/**
 * Returns the current text content of a file in the Y.Doc.
 * Returns null if the file path is not present in the files map.
 * Safe to call from any context — no Monaco dependency.
 */
export function getCurrentFileContent(ydoc: Y.Doc, filePath: string): string | null {
  const filesMap = ydoc.getMap<Y.Text>(YDOC_KEYS.FILES)
  const ytext = filesMap.get(filePath)
  return ytext ? ytext.toString() : null
}

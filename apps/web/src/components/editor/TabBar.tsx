'use client'

import { useRef, useState, useEffect, useCallback } from 'react'
import { X, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Tab } from '@/lib/editor/useMonacoTabs'

interface TabBarProps {
  tabs: Tab[]
  activeFilePath: string | null
  onSelectTab: (filePath: string) => void
  onCloseTab: (filePath: string) => void
}

export function TabBar({ tabs, activeFilePath, onSelectTab, onCloseTab }: TabBarProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const checkOverflow = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 0)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    checkOverflow()
    const observer = new ResizeObserver(checkOverflow)
    observer.observe(el)
    el.addEventListener('scroll', checkOverflow)
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', checkOverflow)
    }
  }, [checkOverflow, tabs])

  const scrollLeft = useCallback(() => {
    scrollRef.current?.scrollBy({ left: -120, behavior: 'smooth' })
  }, [])

  const scrollRight = useCallback(() => {
    scrollRef.current?.scrollBy({ left: 120, behavior: 'smooth' })
  }, [])

  // Ctrl+W / Cmd+W closes the active tab
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'w') {
        e.preventDefault()
        if (activeFilePath) onCloseTab(activeFilePath)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [activeFilePath, onCloseTab])

  return (
    <div className="relative flex items-stretch h-9 bg-background border-b border-border shrink-0">
      {/* Left scroll arrow */}
      {canScrollLeft && (
        <button
          className="absolute left-0 z-10 h-full px-1 bg-background/80 backdrop-blur-sm flex items-center text-muted-foreground hover:text-foreground"
          onClick={scrollLeft}
          tabIndex={-1}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}

      {/* Scrollable tab list */}
      <div
        ref={scrollRef}
        className="flex flex-1 items-stretch overflow-x-auto scrollbar-none"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' } as React.CSSProperties}
      >
        {tabs.map(tab => {
          const isActive = tab.filePath === activeFilePath
          return (
            <button
              key={tab.filePath}
              className={`flex items-center gap-1 px-2 h-full text-sm whitespace-nowrap group border-r border-border transition-colors
                ${isActive
                  ? 'bg-card text-foreground border-b-2 border-b-primary'
                  : 'bg-background text-muted-foreground hover:bg-muted'
                }`}
              onClick={() => onSelectTab(tab.filePath)}
            >
              <span>{tab.fileName}</span>
              <span
                role="button"
                aria-label={`Close ${tab.fileName}`}
                className={`inline-flex items-center justify-center h-4 w-4 rounded-full transition-colors
                  ${isActive ? 'visible' : 'invisible group-hover:visible'}
                  hover:bg-muted`}
                onClick={e => {
                  e.stopPropagation()
                  onCloseTab(tab.filePath)
                }}
              >
                <X className="h-3.5 w-3.5" />
              </span>
            </button>
          )
        })}
      </div>

      {/* Right scroll arrow */}
      {canScrollRight && (
        <button
          className="absolute right-0 z-10 h-full px-1 bg-background/80 backdrop-blur-sm flex items-center text-muted-foreground hover:text-foreground"
          onClick={scrollRight}
          tabIndex={-1}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}

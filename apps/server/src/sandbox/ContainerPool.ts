import Docker from 'dockerode'
import { SANDBOX } from '@itecify/shared'
import { SandboxManager } from './SandboxManager'
import { SandboxLanguage } from './types'

/**
 * Internal pool entry tracking a pre-warmed container with its idle timer.
 */
interface PoolEntry {
  containerId: string
  language: SandboxLanguage
  idleTimer: ReturnType<typeof setTimeout>
}

/**
 * A caller waiting for a container when the pool is exhausted.
 */
interface Waiter {
  resolve: (containerId: string) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
  language: SandboxLanguage
}

/**
 * ContainerPool maintains a set of pre-warmed Docker containers per language
 * to eliminate cold-start latency for sandbox execution.
 *
 * Design decisions:
 * - Composition over inheritance: holds a private SandboxManager instance (D-07)
 * - Eager replenishment: background create fires on acquire, not after release (D-03)
 * - Waiter queue: callers block up to 10s when pool exhausted (D-02)
 * - Idle replacement: containers replaced after SANDBOX.IDLE_TIMEOUT_MS (D-05/D-06)
 * - Replenish retry: one retry on failure, then log and give up (D-04)
 */
export class ContainerPool {
  private readonly docker: Docker
  private readonly manager: SandboxManager
  private readonly poolSize: number
  private readonly MAX_WAITERS = 10
  private readonly WAITER_TIMEOUT_MS = 10_000

  private containers: PoolEntry[] = []
  private waiters: Waiter[] = []
  private draining = false

  constructor(docker?: Docker) {
    this.docker = docker ?? new Docker()
    this.manager = new SandboxManager(this.docker)
    const rawSize = parseInt(process.env.SANDBOX_POOL_SIZE ?? '2', 10)
    this.poolSize = isNaN(rawSize) || rawSize < 1 ? 2 : rawSize
  }

  /**
   * Sweep zombie containers: any container with `itecify-sandbox=true` label
   * that is NOT tracked in the current pool is stopped and removed.
   * Called once at server startup before warmup().
   */
  async sweep(): Promise<void> {
    const listed = await this.docker.listContainers({
      all: true,
      filters: { label: ['itecify-sandbox=true'] },
    })

    const trackedIds = new Set(this.containers.map((e) => e.containerId))

    await Promise.all(
      listed
        .filter((info) => !trackedIds.has(info.Id))
        .map(async (info) => {
          const id = info.Id
          console.log('[ContainerPool] Swept zombie container:', id.slice(0, 12))
          await this.docker.getContainer(id).stop({ t: 2 }).catch(() => {})
          await this.docker.getContainer(id).remove({ force: true }).catch(() => {})
        })
    )
  }

  /**
   * Pre-warm the pool by creating poolSize containers for each supported language.
   * Should be called once after sweep() at server startup.
   */
  async warmup(): Promise<void> {
    const languages = ['node', 'python'] as const

    await Promise.all(
      languages.map(async (language) => {
        const ids = await Promise.all(
          Array.from({ length: this.poolSize }, () => this.manager.create(language))
        )
        for (const containerId of ids) {
          this.containers.push({
            containerId,
            language,
            idleTimer: this.startIdleTimer(containerId, language),
          })
        }
      })
    )

    console.log('[ContainerPool] Warmed up', this.poolSize, 'containers per language')
  }

  /**
   * Acquire a pre-warmed container for the given language.
   * Returns immediately when pool has an available container.
   * Queues the caller with a 10s timeout when pool is exhausted.
   * Rejects immediately if waiter queue is full (> MAX_WAITERS).
   */
  acquire(language: SandboxLanguage): Promise<string> {
    if (this.draining) {
      return Promise.reject(new Error('Pool is draining'))
    }

    const idx = this.containers.findIndex((e) => e.language === language)

    if (idx !== -1) {
      const entry = this.containers.splice(idx, 1)[0]
      clearTimeout(entry.idleTimer)
      // Eager background replenishment — no await (D-03)
      this.replenish(language)
      return Promise.resolve(entry.containerId)
    }

    // Pool exhausted — check waiter queue capacity
    const waitersForLanguage = this.waiters.filter((w) => w.language === language).length
    if (waitersForLanguage >= this.MAX_WAITERS) {
      return Promise.reject(new Error('Pool exhausted: waiter queue full'))
    }

    // Queue the caller with a timeout
    return new Promise<string>((resolve, reject) => {
      const waiter: Waiter = {
        resolve,
        reject,
        language,
        timer: setTimeout(() => {
          const waiterIdx = this.waiters.indexOf(waiter)
          if (waiterIdx !== -1) {
            this.waiters.splice(waiterIdx, 1)
          }
          reject(new Error('Pool exhausted: acquire timed out after 10s'))
        }, this.WAITER_TIMEOUT_MS),
      }
      this.waiters.push(waiter)
    })
  }

  /**
   * Release a container back to the pool after use.
   * The used container is destroyed; a fresh one is created in its place.
   * If a waiter is queued for this language, the fresh container is handed directly to them.
   */
  release(containerId: string, language: SandboxLanguage): void {
    if (this.draining) {
      this.manager.destroy(containerId).catch(() => {})
      return
    }

    const waiterIdx = this.waiters.findIndex((w) => w.language === language)

    if (waiterIdx !== -1) {
      const waiter = this.waiters.splice(waiterIdx, 1)[0]
      clearTimeout(waiter.timer)
      // Destroy the stale container in background, then create a fresh one for the waiter
      this.manager.destroy(containerId).catch(() => {})
      this.manager
        .create(language)
        .then((newId) => waiter.resolve(newId))
        .catch((err) => waiter.reject(err))
    } else {
      // No waiter — destroy old container and replenish the pool
      this.manager.destroy(containerId).catch(() => {})
      this.replenish(language)
    }
  }

  /**
   * Drain the pool: reject all pending waiters and destroy all containers.
   * Sets draining flag so no further acquires or replenishments proceed.
   */
  async drain(): Promise<void> {
    this.draining = true

    // Reject all pending waiters
    for (const waiter of this.waiters) {
      clearTimeout(waiter.timer)
      waiter.reject(new Error('Pool is draining'))
    }
    this.waiters = []

    // Stop all idle timers
    for (const entry of this.containers) {
      clearTimeout(entry.idleTimer)
    }

    // Destroy all containers in parallel
    await Promise.all(
      this.containers.map((e) => this.manager.destroy(e.containerId).catch(() => {}))
    )
    this.containers = []

    console.log('[ContainerPool] Drained all containers')
  }

  /**
   * Returns current pool stats: available containers per language,
   * queued waiter count, and drain state. Used by Phase 12 health checks.
   */
  get stats(): { available: Record<SandboxLanguage, number>; waiters: number; draining: boolean } {
    return {
      available: {
        node: this.containers.filter((e) => e.language === 'node').length,
        python: this.containers.filter((e) => e.language === 'python').length,
      },
      waiters: this.waiters.length,
      draining: this.draining,
    }
  }

  /**
   * Fire-and-forget: create a fresh container and push it into the pool.
   * Retries once on failure, then logs and gives up (D-04).
   */
  private replenish(language: SandboxLanguage): void {
    this.manager
      .create(language)
      .then((containerId) => {
        this.containers.push({
          containerId,
          language,
          idleTimer: this.startIdleTimer(containerId, language),
        })
      })
      .catch((err) => {
        console.error('[ContainerPool] Replenish failed, retrying once:', (err as Error).message)
        this.manager
          .create(language)
          .then((containerId) => {
            this.containers.push({
              containerId,
              language,
              idleTimer: this.startIdleTimer(containerId, language),
            })
          })
          .catch((retryErr) => {
            console.error(
              '[ContainerPool] Replenish retry failed:',
              (retryErr as Error).message
            )
          })
      })
  }

  /**
   * Start an idle timer for a pool entry. When the timer fires, the container
   * is removed from the pool, destroyed, and a fresh replacement is replenished.
   */
  private startIdleTimer(
    containerId: string,
    language: SandboxLanguage
  ): ReturnType<typeof setTimeout> {
    return setTimeout(() => {
      const idx = this.containers.findIndex((e) => e.containerId === containerId)
      if (idx !== -1) {
        this.containers.splice(idx, 1)
        this.manager.destroy(containerId).catch(() => {})
        this.replenish(language)
      }
    }, SANDBOX.IDLE_TIMEOUT_MS)
  }
}

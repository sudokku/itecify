import { EventEmitter } from 'events'
import Docker from 'dockerode'
import { SandboxStatus } from '@itecify/shared'
import { SANDBOX } from '@itecify/shared'
import { SandboxLanguage } from './types'

/**
 * Docker image names keyed by language.
 */
const IMAGE_MAP: Record<SandboxLanguage, string> = {
  node: 'itecify/node-sandbox:latest',
  python: 'itecify/python-sandbox:latest',
}

/**
 * Conversion helpers: SANDBOX constants -> dockerode HostConfig values.
 * MEMORY_LIMIT is '256m' (string) -> must be bytes for dockerode Memory field.
 * CPU_LIMIT is 0.5 (number) -> must be nanocpus for dockerode NanoCpus field.
 */
const MEMORY_BYTES = 256 * 1024 * 1024              // 268435456
const NANOCPUS = SANDBOX.CPU_LIMIT * 1_000_000_000   // 500_000_000

export class SandboxManager extends EventEmitter {
  private docker: Docker

  constructor(docker?: Docker) {
    super()
    this.docker = docker ?? new Docker()
  }

  /**
   * Create and start a sandboxed container for the given language.
   * Emits: 'status' -> 'creating', then 'running' or 'error'.
   * Returns the container ID.
   */
  async create(language: SandboxLanguage): Promise<string> {
    const pendingId = `pending-${Date.now()}`
    this.emit('status', pendingId, 'creating' as SandboxStatus)

    try {
      const container = await this.docker.createContainer({
        Image: IMAGE_MAP[language],
        Cmd: ['bash'],                    // keep container alive with interactive shell
        OpenStdin: true,                  // required to keep bash running
        Labels: {
          'itecify-sandbox': 'true',      // for Phase 11 sweeper
          'itecify-language': language,
        },
        HostConfig: {
          Memory: MEMORY_BYTES,           // 268435456 bytes (256MB)
          NanoCpus: NANOCPUS,             // 500_000_000 (0.5 cores)
          PidsLimit: SANDBOX.PID_LIMIT,   // 100 -- direct, no conversion needed
          NetworkMode: 'none',            // no outbound internet
          CapDrop: ['ALL'],               // drop all Linux capabilities
          ReadonlyRootfs: false,          // writable -- putArchive requires it
        },
      })

      await container.start()

      const containerId = container.id
      this.emit('status', containerId, 'running' as SandboxStatus)
      return containerId
    } catch (err) {
      this.emit('status', pendingId, 'error' as SandboxStatus)
      throw err
    }
  }

  /**
   * Stop and remove a container by ID.
   * Emits: 'status' -> 'stopped' on success, 'error' on remove failure.
   */
  async destroy(containerId: string): Promise<void> {
    const container = this.docker.getContainer(containerId)
    try {
      await container.stop({ t: 5 })   // 5s grace period
    } catch {
      // container may already be stopped -- ignore
    }
    try {
      await container.remove({ force: true })
    } catch (err) {
      this.emit('status', containerId, 'error' as SandboxStatus)
      throw err
    }
    this.emit('status', containerId, 'stopped' as SandboxStatus)
  }
}

export { IMAGE_MAP, MEMORY_BYTES, NANOCPUS }

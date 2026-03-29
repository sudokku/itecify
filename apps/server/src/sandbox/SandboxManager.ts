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
    throw new Error('Not implemented — see Plan 10-02')
  }

  /**
   * Stop and remove a container by ID.
   * Emits: 'status' -> 'stopped'.
   */
  async destroy(containerId: string): Promise<void> {
    throw new Error('Not implemented — see Plan 10-02')
  }
}

export { IMAGE_MAP, MEMORY_BYTES, NANOCPUS }

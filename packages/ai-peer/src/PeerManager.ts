import { AIPeer } from './AIPeer'

export class PeerManager {
  private peers = new Map<string, Promise<AIPeer>>()
  private idleTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly IDLE_TIMEOUT = 30_000

  constructor(private serviceJwt: string) {}

  getExisting(projectId: string): Promise<AIPeer> | null {
    return this.peers.get(projectId) ?? null
  }

  async getOrCreate(projectId: string): Promise<AIPeer> {
    const existing = this.peers.get(projectId)
    if (existing) {
      return existing
    }

    // Cancel any pending idle timer for this room
    const existingTimer = this.idleTimers.get(projectId)
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer)
      this.idleTimers.delete(projectId)
    }

    const peerPromise = AIPeer.connect(projectId, this.serviceJwt)

    // Store immediately for dedup
    this.peers.set(projectId, peerPromise)

    // Clean up on connection failure
    peerPromise.catch(() => {
      this.peers.delete(projectId)
    })

    // Set up awareness monitoring after peer is ready
    peerPromise.then((peer) => {
      this.watchAwareness(projectId, peer)
    }).catch(() => {
      // already handled by the catch above
    })

    return peerPromise
  }

  private watchAwareness(projectId: string, peer: AIPeer): void {
    const awareness = peer.awareness

    if (!awareness) {
      return
    }

    awareness.on('change', () => {
      const states = awareness.getStates()
      const humanCount = Array.from(states.values()).filter(
        (s: unknown) => s && !(s as Record<string, unknown>).isAI,
      ).length

      if (humanCount === 0 && !this.idleTimers.has(projectId)) {
        this.idleTimers.set(
          projectId,
          setTimeout(() => {
            void this.destroyPeer(projectId)
          }, this.IDLE_TIMEOUT),
        )
      } else if (humanCount > 0 && this.idleTimers.has(projectId)) {
        clearTimeout(this.idleTimers.get(projectId))
        this.idleTimers.delete(projectId)
      }
    })
  }

  private async destroyPeer(projectId: string): Promise<void> {
    const peerPromise = this.peers.get(projectId)
    if (!peerPromise) {
      return
    }

    this.peers.delete(projectId)
    this.idleTimers.delete(projectId)

    const peer = await peerPromise
    peer.destroy()
  }

  async destroyAll(): Promise<void> {
    // Clear all idle timers
    for (const timer of this.idleTimers.values()) {
      clearTimeout(timer)
    }
    this.idleTimers.clear()

    // Destroy all peers
    await Promise.all(
      Array.from(this.peers.entries()).map(async ([, peerPromise]) => {
        const peer = await peerPromise
        peer.destroy()
      }),
    )

    this.peers.clear()
  }
}

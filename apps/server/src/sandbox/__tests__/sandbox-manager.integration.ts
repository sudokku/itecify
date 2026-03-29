import assert from 'node:assert/strict'
import Docker from 'dockerode'
import { SandboxManager } from '../SandboxManager'
import type { SandboxStatus } from '@itecify/shared'

const docker = new Docker()
const manager = new SandboxManager(docker)

async function main() {
  const events: Array<{ id: string; status: SandboxStatus }> = []
  manager.on('status', (id: string, status: SandboxStatus) => {
    events.push({ id, status })
  })

  // --- SC-1: Create container and verify HostConfig ---
  console.log('SC-1: Creating node sandbox...')
  const containerId = await manager.create('node')
  console.log(`  Container: ${containerId.slice(0, 12)}`)

  const info = await docker.getContainer(containerId).inspect()

  // Memory: 268435456 bytes (256MB)
  assert.equal(info.HostConfig.Memory, 268435456, 'Memory should be 256MB in bytes')

  // NanoCpus: 500_000_000 (0.5 cores)
  assert.equal(info.HostConfig.NanoCpus, 500_000_000, 'NanoCpus should be 500000000')

  // PidsLimit: 100
  assert.equal(info.HostConfig.PidsLimit, 100, 'PidsLimit should be 100')

  // NetworkMode: 'none'
  assert.equal(info.HostConfig.NetworkMode, 'none', 'NetworkMode should be none')

  // CapDrop: ['ALL']
  assert.deepEqual(info.HostConfig.CapDrop, ['ALL'], 'CapDrop should be ["ALL"]')

  // Container must be running
  assert.equal(info.State.Running, true, 'Container should be running')

  // Labels
  assert.equal(info.Config.Labels['itecify-sandbox'], 'true', 'Label itecify-sandbox should be true')
  assert.equal(info.Config.Labels['itecify-language'], 'node', 'Label itecify-language should be node')

  console.log('  PASS: All HostConfig fields verified')

  // --- SC-5 (partial): Verify status events ---
  console.log('SC-5: Verifying status events...')

  // Should have creating and running events
  const statuses = events.filter(e => e.id === containerId || e.status === 'creating').map(e => e.status)
  assert.ok(statuses.includes('creating'), 'Should have emitted creating event')
  assert.ok(statuses.includes('running'), 'Should have emitted running event')

  // Destroy and verify stopped event
  console.log('  Destroying container...')
  await manager.destroy(containerId)

  const destroyEvents = events.filter(e => e.id === containerId).map(e => e.status)
  assert.ok(destroyEvents.includes('stopped'), 'Should have emitted stopped event')

  // Verify container is actually gone
  try {
    await docker.getContainer(containerId).inspect()
    assert.fail('Container should not exist after destroy')
  } catch (err: any) {
    assert.equal(err.statusCode, 404, 'Container inspect should return 404')
  }

  console.log('  PASS: Status events verified')
  console.log('\nAll SandboxManager assertions passed!')
}

main().catch(err => {
  console.error('FAIL:', err.message)
  process.exit(1)
})

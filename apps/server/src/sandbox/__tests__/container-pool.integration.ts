// Set pool size to 1 per language to minimize Docker resource usage during test
process.env.SANDBOX_POOL_SIZE = '1'

import assert from 'node:assert/strict'
import Docker from 'dockerode'
import { ContainerPool } from '../ContainerPool'

const docker = new Docker()

async function main() {
  const pool = new ContainerPool(docker)

  // --- SC-1: Warmup pre-creates containers (SBOX-07) ---
  console.log('SC-1: Testing pool warmup...')
  await pool.warmup()

  assert.equal(pool.stats.available.node, 1, 'Should have 1 pre-warmed node container')
  assert.equal(pool.stats.available.python, 1, 'Should have 1 pre-warmed python container')
  console.log('SC-1 PASS: Pool warmed up 1 container per language')

  // --- SC-2: Acquire returns pre-warmed container without cold create (SBOX-07) ---
  console.log('SC-2: Testing acquire returns pre-warmed container...')
  const containerId = await pool.acquire('node')

  assert.equal(typeof containerId, 'string', 'containerId should be a string')
  assert.ok(containerId.length > 0, 'containerId should not be empty')

  const info = await docker.getContainer(containerId).inspect()
  assert.equal(info.State.Running, true, 'Container should be running')
  assert.equal(info.Config.Labels['itecify-language'], 'node', 'Label itecify-language should be node')

  assert.equal(pool.stats.available.node, 0, 'Node pool should be depleted after acquire')
  console.log('SC-2 PASS: acquire() returned pre-warmed container')

  // --- SC-3: Waiter queue resolves on release (SBOX-07) ---
  console.log('SC-3: Testing waiter queue resolves on release...')
  // Node pool is at 0 — this acquire will queue
  const waiterPromise = pool.acquire('node')
  assert.equal(pool.stats.waiters, 1, 'Should have 1 waiter in queue')

  // Release the container from SC-2 — should resolve the waiter
  pool.release(containerId, 'node')
  const waitedId = await waiterPromise
  assert.equal(typeof waitedId, 'string', 'waitedId should be a string')
  assert.equal(pool.stats.waiters, 0, 'Waiters should be 0 after resolution')
  console.log('SC-3 PASS: Waiter resolved after release')

  // --- SC-4: Drain removes all containers (SBOX-07) ---
  console.log('SC-4: Testing drain removes all containers...')
  // Release the container acquired by the waiter
  pool.release(waitedId, 'node')

  // Wait for background replenishment to complete before draining
  await new Promise((r) => setTimeout(r, 2000))

  await pool.drain()
  assert.equal(pool.stats.available.node, 0, 'Node pool should be empty after drain')
  assert.equal(pool.stats.available.python, 0, 'Python pool should be empty after drain')

  // Verify no itecify-sandbox containers remain in Docker
  const remaining = await docker.listContainers({
    all: true,
    filters: { label: ['itecify-sandbox=true'] },
  })
  assert.equal(remaining.length, 0, 'No itecify-sandbox containers should remain after drain')
  console.log('SC-4 PASS: drain() removed all containers')

  // --- SC-5: Sweep removes zombie containers (SBOX-06) ---
  console.log('SC-5: Testing sweep removes zombie containers...')

  // Manually create a "zombie" container outside of pool management
  const zombie = await docker.createContainer({
    Image: 'itecify/node-sandbox:latest',
    Cmd: ['bash'],
    OpenStdin: true,
    Labels: { 'itecify-sandbox': 'true', 'itecify-language': 'node' },
  })
  await zombie.start()
  const zombieId = zombie.id

  // Create a fresh pool instance that does not track the zombie
  const pool2 = new ContainerPool(docker)
  await pool2.sweep()

  // Verify the zombie is gone
  try {
    await docker.getContainer(zombieId).inspect()
    assert.fail('Zombie container should have been removed by sweep()')
  } catch (err: any) {
    assert.equal(err.statusCode, 404, 'Zombie container inspect should return 404 after sweep')
  }

  // Drain pool2 (no warmup was called — should be a no-op)
  await pool2.drain()
  console.log('SC-5 PASS: sweep() removed zombie container')

  console.log('\nAll ContainerPool integration tests passed!')
}

main().catch(async (err) => {
  console.error('FAIL:', err.message)
  // Best-effort cleanup of any leftover sandbox containers
  const docker = new Docker()
  const containers = await docker.listContainers({
    all: true,
    filters: { label: ['itecify-sandbox=true'] },
  })
  for (const c of containers) {
    await docker.getContainer(c.Id).remove({ force: true }).catch(() => {})
  }
  process.exit(1)
})

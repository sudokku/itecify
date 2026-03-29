import assert from 'node:assert/strict'
import Docker from 'dockerode'
import { SandboxManager } from '../SandboxManager'
import { CodeExecutor } from '../CodeExecutor'
import { TimeoutError } from '../types'
import { SANDBOX } from '@itecify/shared'
import type { SandboxStatus } from '@itecify/shared'

const docker = new Docker()
const manager = new SandboxManager(docker)
const executor = new CodeExecutor(docker)

// Track all containers for cleanup
const containers: string[] = []

async function cleanup() {
  for (const id of containers) {
    try {
      await manager.destroy(id)
    } catch {
      // already removed
    }
  }
}

async function testSC1_HostConfig() {
  console.log('\n=== SC-1: Container HostConfig lockdown ===')
  const containerId = await manager.create('node')
  containers.push(containerId)

  const info = await docker.getContainer(containerId).inspect()

  assert.equal(info.HostConfig.Memory, 268435456, 'Memory = 256MB in bytes')
  assert.equal(info.HostConfig.NanoCpus, 500_000_000, 'NanoCpus = 0.5 cores')
  assert.equal(info.HostConfig.PidsLimit, 100, 'PidsLimit = 100')
  assert.equal(info.HostConfig.NetworkMode, 'none', 'NetworkMode = none')
  assert.deepEqual(info.HostConfig.CapDrop, ['ALL'], 'CapDrop = ["ALL"]')
  assert.equal(info.State.Running, true, 'Container is running')

  console.log('  PASS: All HostConfig fields verified via docker inspect')
  return containerId
}

async function testSC2_WriteFiles(containerId: string) {
  console.log('\n=== SC-2: File injection with correct ownership ===')
  const container = docker.getContainer(containerId)

  // Write files including a nested directory path
  await executor.writeFiles(container, {
    'index.js': 'console.log("hello from index")\n',
    'src/utils.js': 'module.exports = { add: (a, b) => a + b }\n',
  })

  // Verify files exist at correct paths with uid:gid 1000:1000
  const checkExec = await container.exec({
    Cmd: ['bash', '-c', 'ls -ln /app/index.js /app/src/utils.js'],
    AttachStdout: true,
    AttachStderr: true,
    Tty: false,
  })
  const checkStream = await checkExec.start({ hijack: true, stdin: false })

  const output = await new Promise<string>((resolve, reject) => {
    const bufs: Buffer[] = []
    const pass = new (require('stream').PassThrough)()
    docker.modem.demuxStream(checkStream, pass, pass)
    pass.on('data', (d: Buffer) => bufs.push(d))
    checkStream.on('end', () => resolve(Buffer.concat(bufs).toString()))
    checkStream.on('error', reject)
  })

  // ls -ln shows numeric uid:gid. Both should be 1000:1000
  const lines = output.trim().split('\n')
  for (const line of lines) {
    const parts = line.split(/\s+/)
    // parts[2] = uid, parts[3] = gid
    assert.equal(parts[2], '1000', `uid should be 1000: ${line}`)
    assert.equal(parts[3], '1000', `gid should be 1000: ${line}`)
  }

  console.log('  PASS: Files at /app with uid:gid 1000:1000')
}

async function testSC3_StreamingOutput(containerId: string) {
  console.log('\n=== SC-3: Streaming stdout/stderr within 500ms ===')
  const container = docker.getContainer(containerId)

  // Write a script that outputs to both stdout and stderr
  await executor.writeFiles(container, {
    'stream-test.js': [
      'process.stdout.write("stdout-line\\n")',
      'process.stderr.write("stderr-line\\n")',
      'process.stdout.write("stdout-second\\n")',
    ].join('\n') + '\n',
  })

  const chunks: Array<{ stream: string; data: string }> = []
  const startTime = Date.now()
  let firstChunkTime: number | null = null

  for await (const chunk of executor.executeWithTimeout(
    container,
    ['node', 'stream-test.js'],
    SANDBOX.EXEC_TIMEOUT_MS
  )) {
    if (firstChunkTime === null) {
      firstChunkTime = Date.now()
    }
    chunks.push(chunk)
  }

  // Verify we got output within 500ms
  assert.ok(firstChunkTime !== null, 'Should have received at least one chunk')
  const latency = firstChunkTime! - startTime
  console.log(`  First chunk latency: ${latency}ms`)
  assert.ok(latency < 500, `First chunk should arrive within 500ms, got ${latency}ms`)

  // Verify we got both stdout and stderr chunks
  const stdoutChunks = chunks.filter(c => c.stream === 'stdout')
  const stderrChunks = chunks.filter(c => c.stream === 'stderr')
  assert.ok(stdoutChunks.length > 0, 'Should have stdout chunks')
  assert.ok(stderrChunks.length > 0, 'Should have stderr chunks')

  // Verify content
  const allStdout = stdoutChunks.map(c => c.data).join('')
  const allStderr = stderrChunks.map(c => c.data).join('')
  assert.ok(allStdout.includes('stdout-line'), 'stdout should contain stdout-line')
  assert.ok(allStderr.includes('stderr-line'), 'stderr should contain stderr-line')

  console.log(`  PASS: ${chunks.length} chunks received, stdout and stderr separated`)
}

async function testSC4_Timeout(containerId: string) {
  console.log('\n=== SC-4: 30s timeout kills exec, container survives ===')
  const container = docker.getContainer(containerId)

  // Write an infinite loop script
  await executor.writeFiles(container, {
    'infinite.js': 'setInterval(() => console.log("tick"), 1000)\n',
  })

  // Use a short timeout (3s) for test speed -- the mechanism is the same as 30s
  const shortTimeout = 3_000
  const startTime = Date.now()
  let gotTimeout = false
  const chunks: Array<{ stream: string; data: string }> = []

  try {
    for await (const chunk of executor.executeWithTimeout(
      container,
      ['node', 'infinite.js'],
      shortTimeout
    )) {
      chunks.push(chunk)
    }
    assert.fail('Should have thrown TimeoutError')
  } catch (err) {
    gotTimeout = err instanceof TimeoutError
    assert.ok(gotTimeout, `Should throw TimeoutError, got: ${err}`)
  }

  const elapsed = Date.now() - startTime
  console.log(`  Elapsed: ${elapsed}ms (timeout was ${shortTimeout}ms)`)
  assert.ok(elapsed >= shortTimeout - 500, 'Should have waited close to timeout')
  assert.ok(elapsed < shortTimeout + 5_000, 'Should not wait much longer than timeout')

  // Got some output before timeout (at least one "tick")
  const allOutput = chunks.map(c => c.data).join('')
  assert.ok(allOutput.includes('tick'), 'Should have received output before timeout')

  // Container must still be running (only exec was killed, not the container)
  const info = await container.inspect()
  assert.equal(info.State.Running, true, 'Container should still be running after timeout')

  console.log('  PASS: TimeoutError thrown, container still running')
}

async function testSC5_DestroyAndEvents() {
  console.log('\n=== SC-5: Destroy + status events ===')
  const events: Array<{ id: string; status: SandboxStatus }> = []

  // Create a fresh manager to capture events cleanly
  const testManager = new SandboxManager(docker)
  testManager.on('status', (id: string, status: SandboxStatus) => {
    events.push({ id, status })
  })

  const containerId = await testManager.create('node')

  // Verify creating and running events were emitted
  const createEvents = events.map(e => e.status)
  assert.ok(createEvents.includes('creating'), 'Should emit creating')
  assert.ok(createEvents.includes('running'), 'Should emit running')

  // Destroy
  await testManager.destroy(containerId)

  const allStatuses = events.filter(e => e.id === containerId).map(e => e.status)
  assert.ok(allStatuses.includes('stopped'), 'Should emit stopped after destroy')

  // Verify container is gone
  try {
    await docker.getContainer(containerId).inspect()
    assert.fail('Container should be removed')
  } catch (err: any) {
    assert.equal(err.statusCode, 404, 'inspect should 404')
  }

  console.log('  PASS: creating -> running -> stopped events, container removed')
}

async function main() {
  try {
    // SC-1: HostConfig lockdown
    const containerId = await testSC1_HostConfig()

    // SC-2: File injection with correct ownership (reuses SC-1 container)
    await testSC2_WriteFiles(containerId)

    // SC-3: Streaming output (reuses SC-1 container)
    await testSC3_StreamingOutput(containerId)

    // SC-4: Timeout (reuses SC-1 container -- container survives timeout)
    await testSC4_Timeout(containerId)

    // SC-5: Destroy and status events (creates its own container)
    await testSC5_DestroyAndEvents()

    console.log('\n========================================')
    console.log('ALL 5 SUCCESS CRITERIA PASSED')
    console.log('========================================')
  } catch (err) {
    console.error('\nFAIL:', err)
    process.exit(1)
  } finally {
    await cleanup()
  }
}

main()

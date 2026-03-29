---
status: diagnosed
trigger: "Unauthenticated bare WebSocket connections to Hocuspocus (port 3001) stay open (readyState: 1 OPEN). The onAuthenticate hook only fires when a Y.js client initiates the Hocuspocus protocol handshake, not when a raw WebSocket connection is made."
created: 2026-03-29T00:00:00Z
updated: 2026-03-29T00:00:00Z
---

## Current Focus

hypothesis: CONFIRMED — onAuthenticate is a Hocuspocus protocol-layer hook, not a transport-layer hook. It only runs when the client sends a Y.js Auth message (MessageType.Auth). A bare WS connection that never sends any binary Hocuspocus message will sit open indefinitely because no hook is ever triggered on a silent WebSocket.
test: N/A — root cause confirmed by reading hocuspocus-server.cjs ClientConnection constructor and setupHttpUpgrade.
expecting: N/A
next_action: Provide fix recommendation to implementer.

## Symptoms

expected: Unauthenticated WebSocket connections should be rejected/closed immediately at the transport layer.
actual: Bare WS connections (e.g. `new WebSocket("ws://localhost:3001")`) reach readyState OPEN and stay open forever.
errors: None (no error is thrown — the connection is silently accepted).
reproduction: Open any WebSocket client to ws://localhost:3001 without sending any data. Connection stays open indefinitely.
started: Always — the current hocuspocus.ts has no transport-level auth.

## Eliminated

- hypothesis: onAuthenticate can be used for transport-level rejection
  evidence: onAuthenticate is only called from handleQueueingMessage() (line 1952 in hocuspocus-server.cjs), which only fires when a client sends a Y.js binary message with MessageType.Auth. A bare WebSocket that sends no messages never triggers onAuthenticate at all.
  timestamp: 2026-03-29

- hypothesis: onConnect could be used to reject bare connections early
  evidence: onConnect is also triggered from within handleQueueingMessage(), i.e., it fires only after receiving the first Y.js protocol message. A silent connection never reaches it either.
  timestamp: 2026-03-29

## Evidence

- timestamp: 2026-03-29
  checked: hocuspocus-server.cjs Server.setupHttpUpgrade (lines 2648-2672)
  found: The HTTP "upgrade" event fires onUpgrade hooks BEFORE the WebSocket handshake is completed. If onUpgrade throws an empty error (i.e., `throw undefined` or `Promise.reject()`), handleUpgrade is never called — but the socket is NOT automatically destroyed by Hocuspocus. If onUpgrade throws a non-empty error, it re-throws to the process level. The hook receives { request: IncomingMessage, socket: net.Socket, head: Buffer, instance: Hocuspocus }.
  implication: onUpgrade is the correct interception point for transport-level auth, but the implementer must manually call socket.destroy() after rejecting, since Hocuspocus leaves socket lifecycle management to the hook.

- timestamp: 2026-03-29
  checked: hocuspocus-server.cjs ClientConnection constructor (lines 1925-1983)
  found: The messageHandler attached to each WebSocket listens for incoming data. On first message for a documentName, it queues the message and calls handleQueueingMessage. Inside handleQueueingMessage, it checks if the message type is MessageType.Auth (integer). Only then does it call onConnect then onAuthenticate. If the WebSocket never sends a message, these hooks never fire. The connection stays open until the ping interval (configuration.timeout) kills it — but that timeout is a liveness check, not an auth timeout.
  implication: A silent attacker connection will stay open for the full ping interval (default: 30 seconds in the Hocuspocus defaults) before timing out. Multiple such connections can exhaust server resources.

- timestamp: 2026-03-29
  checked: types.d.ts — onUpgradePayload interface
  found: interface onUpgradePayload { request: IncomingMessage; socket: any; head: any; instance: Hocuspocus; }
  implication: The raw net.Socket is directly accessible in onUpgrade. A JWT in the request URL query string or Sec-WebSocket-Protocol header is readable from request.url / request.headers at this point.

- timestamp: 2026-03-29
  checked: types.d.ts — Configuration.onUpgrade
  found: onUpgrade?(data: onUpgradePayload): Promise<any>; — it is a first-class optional config key, same as onAuthenticate. It is not extension-only.
  implication: The fix is a single async onUpgrade function added to the existing Server({ ... }) config object in hocuspocus.ts — no new file or class needed.

- timestamp: 2026-03-29
  checked: hocuspocus-server.cjs lines 2663-2671 (catch block in setupHttpUpgrade)
  found: If onUpgrade throws an empty/falsy error (throw undefined / Promise.reject(undefined)), Hocuspocus does NOT call handleUpgrade, but also does NOT destroy the socket. The socket remains open as a raw TCP connection.
  implication: The onUpgrade implementation MUST explicitly call socket.end() or socket.destroy() to close the TCP connection before throwing the empty error. Failing to do so leaves the TCP socket open even though no WS upgrade happens.

## Resolution

root_cause: >
  onAuthenticate is a Hocuspocus Y.js protocol-layer hook. It only fires when a connected WebSocket client sends a binary Y.js message with type MessageType.Auth. A bare WebSocket connection that never sends any data will never trigger onAuthenticate (or onConnect), and will remain in readyState OPEN until the server's ping-timeout fires. There is no timeout applied to unauthenticated silent connections.

  The fix layer Hocuspocus provides for this is onUpgrade — a hook that runs inside the raw HTTP "upgrade" event handler before the WebSocket handshake is completed. At this point the TCP socket has not yet been promoted to a WebSocket, and the implementer has full control: read the Authorization header or a ?token= query param from the IncomingMessage, verify the JWT, and either allow the upgrade to proceed (return normally) or reject it (call socket.end() with a 401 HTTP response, then throw falsy to suppress the default handler).

fix: >
  Add an async onUpgrade hook to the Server config in hocuspocus.ts that:
  1. Extracts the JWT from the "authorization" header (Bearer token) or a "token" URL query parameter.
  2. Calls jwtVerify with the AUTH_SECRET (same logic already in onAuthenticate).
  3. On failure: writes an HTTP 401 response directly to the raw socket, calls socket.destroy(), then throws undefined (falsy) to prevent Hocuspocus from calling handleUpgrade.
  4. On success: returns normally — Hocuspocus proceeds with handleUpgrade and the Y.js handshake begins.

  The onAuthenticate hook should be KEPT as-is for defense-in-depth (it validates the per-document token at the protocol layer), but onUpgrade becomes the first gate.

  Socket rejection pattern (Node.js ws library convention):
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    socket.destroy();
    throw undefined;  // falsy — Hocuspocus suppresses default handler

verification: N/A — diagnose-only mode
files_changed: []

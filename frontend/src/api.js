// Thin client for the FastAPI backend. Vite proxies /api to it in development.

async function errorMessage(response) {
  try {
    const body = await response.json()
    if (typeof body.detail === 'string') return body.detail
    if (Array.isArray(body.detail)) return body.detail.map((d) => d.msg).join('; ')
  } catch {
    // Not JSON: fall back to the status line.
  }
  return `Request failed (${response.status})`
}

async function request(method, path, body) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) throw new Error(await errorMessage(response))
  return response.json()
}

export const api = {
  threads: () => request('GET', '/threads'),
  newThread: () => request('POST', '/threads'),
  messages: (threadId) => request('GET', `/threads/${encodeURIComponent(threadId)}/messages`),
  settings: () => request('GET', '/settings'),
  patchSettings: (patch) => request('PATCH', '/settings', patch),
  resetSettings: () => request('DELETE', '/settings'),
}

// Splits a server-sent-events buffer into parsed events and the incomplete remainder.
export function parseFrames(buffer) {
  const frames = buffer.split('\n\n')
  const rest = frames.pop()
  const events = []
  for (const frame of frames) {
    const data = frame.split('\n').filter((line) => line.startsWith('data: ')).map((line) => line.slice(6))
    if (data.length) events.push(JSON.parse(data.join('\n')))
  }
  return { events, rest }
}

// EventSource only does GET, so the turn is a POST read as a stream.
export async function streamTurn(threadId, query, onEvent) {
  const response = await fetch(`/api/threads/${encodeURIComponent(threadId)}/turns`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  if (!response.ok) throw new Error(await errorMessage(response))

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const { events, rest } = parseFrames(buffer)
    buffer = rest
    events.forEach(onEvent)
  }
}

import { describe, expect, it, vi } from 'vitest'
import { parseFrames, streamTurn } from '../api'

describe('parseFrames', () => {
  it('returns complete events and keeps the unfinished tail', () => {
    const { events, rest } = parseFrames('data: {"type":"a"}\n\ndata: {"type":"b"}\n\ndata: {"ty')
    expect(events).toEqual([{ type: 'a' }, { type: 'b' }])
    expect(rest).toBe('data: {"ty')
  })

  it('ignores frames without a data line', () => {
    expect(parseFrames(': keepalive\n\n').events).toEqual([])
  })
})

function streamOf(chunks) {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)))
      controller.close()
    },
  })
}

describe('streamTurn', () => {
  it('delivers events split across network chunks, in order', async () => {
    const body = streamOf(['data: {"type":"context","per', 'cent":1}\n\ndata: {"type":"answer","text":"hi"}\n', '\ndata: {"type":"done"}\n\n'])
    global.fetch = vi.fn().mockResolvedValue({ ok: true, body })
    const events = []

    await streamTurn('t1', 'Why?', (e) => events.push(e))

    expect(fetch).toHaveBeenCalledWith('/api/threads/t1/turns', expect.objectContaining({ method: 'POST' }))
    expect(events.map((e) => e.type)).toEqual(['context', 'answer', 'done'])
    expect(events[0].percent).toBe(1)
  })

  it('raises the server detail when the turn is refused', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false, status: 409, json: async () => ({ detail: 'Another question is still being answered.' }),
    })
    await expect(streamTurn('t1', 'Why?', () => {})).rejects.toThrow('Another question is still being answered.')
  })
})

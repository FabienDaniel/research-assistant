import { useEffect, useRef, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { Check, ChevronDown, ChevronRight, Send, X } from 'lucide-react'
import { api, streamTurn } from '../api'
import { Button, Helper, Mono, PageTitle, Spinner, Tag, Textarea } from '../ui'

const formatTokens = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))

function Bubble({ role, children }) {
  const user = role === 'user'
  return (
    <div style={{ display: 'flex', justifyContent: user ? 'flex-end' : 'flex-start' }}>
      <div style={{
        maxWidth: user ? '75%' : '100%', padding: '10px 14px', borderRadius: 'var(--radius-card)',
        background: user ? 'var(--bubble-user-bg)' : 'var(--bubble-assistant-bg)',
        border: `1px solid ${user ? 'var(--bubble-user-border)' : 'var(--bubble-assistant-border)'}`,
        whiteSpace: user ? 'pre-wrap' : 'normal', overflowWrap: 'anywhere',
      }}>
        {children}
      </div>
    </div>
  )
}

function StepRow({ event }) {
  switch (event.type) {
    case 'context':
      return <Helper>Context window at {event.percent}% ({formatTokens(event.tokens)} of {formatTokens(event.max)} tokens)</Helper>
    case 'offload':
      return (
        <Helper>
          Older conversation offloaded to summary {event.summary_ids.map((id) => <Mono key={id}>{id} </Mono>)}
          ({event.percent}% after offload)
        </Helper>
      )
    case 'tools':
      return <Helper>Tools offered: {event.names.map((n) => <Mono key={n} style={{ marginRight: 6 }}>{n}</Mono>)}</Helper>
    case 'iteration':
      return <Helper style={{ marginTop: 4, color: 'var(--text-2)', fontWeight: 500 }}>Step {event.n}</Helper>
    case 'tool_call': {
      const ok = event.status === 'success'
      return (
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', paddingLeft: 8 }}>
          <span style={{ marginTop: 2, color: ok ? 'var(--good)' : 'var(--bad)' }}>{ok ? <Check size={14} /> : <X size={14} />}</span>
          <div style={{ minWidth: 0 }}>
            <Mono style={{ fontWeight: 500 }}>{event.name}</Mono>{' '}
            <Mono style={{ color: 'var(--muted)' }}>{typeof event.args === 'string' ? event.args : JSON.stringify(event.args)}</Mono>
            <Helper style={{ overflowWrap: 'anywhere' }}>{event.result_preview}</Helper>
          </div>
        </div>
      )
    }
    default:
      return null
  }
}

function Steps({ events, running }) {
  const [open, setOpen] = useState(running)
  useEffect(() => { if (!running) setOpen(false) }, [running])
  const shown = events.filter((e) => e.type !== 'answer' && e.type !== 'done')
  if (!shown.length && !running) return null
  const toolCalls = events.filter((e) => e.type === 'tool_call').length

  return (
    <div style={{ border: '1px solid var(--line-soft)', borderRadius: 'var(--radius-row)', background: 'var(--surface-2)' }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', padding: '6px 10px', cursor: 'pointer', color: 'var(--text-2)', fontSize: 'var(--t-12-5)' }}
      >
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        {running ? <><Spinner size={12} /> Working…</> : `${toolCalls} tool call${toolCalls === 1 ? '' : 's'}`}
      </button>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '2px 12px 10px 30px' }}>
          {shown.map((e, i) => <StepRow key={i} event={e} />)}
        </div>
      )}
    </div>
  )
}

export default function Chat({ threadId }) {
  const { reloadThreads } = useOutletContext()
  const [messages, setMessages] = useState([])
  const [loadError, setLoadError] = useState(null)
  const [turn, setTurn] = useState(null) // { query, events, error } while a question is being answered
  const [draft, setDraft] = useState('')
  const bottom = useRef(null)

  useEffect(() => {
    api.messages(threadId).then(setMessages, (e) => setLoadError(e.message))
  }, [threadId])

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }) }, [messages, turn])

  const lastContext = [...(turn?.events || []), ...messages.flatMap((m) => m.events || [])].reverse().find((e) => e.type === 'context')

  const ask = async () => {
    const query = draft.trim()
    if (!query || turn) return
    setDraft('')
    const events = []
    setTurn({ query, events: [], error: null })
    let error = null
    try {
      await streamTurn(threadId, query, (event) => {
        if (event.type === 'error') error = event.message
        events.push(event)
        setTurn({ query, events: [...events], error })
      })
    } catch (e) {
      error = e.message
    }

    const answer = events.find((e) => e.type === 'answer')
    if (answer) {
      setMessages((prev) => [...prev, { role: 'user', content: query }, { role: 'assistant', content: answer.text, events }])
      setTurn(null)
      reloadThreads()
    } else {
      setTurn({ query, events, error: error || 'The turn ended without an answer.', done: true })
      if (!error) reloadThreads()
    }
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      ask()
    }
  }

  const running = !!turn && !turn.done

  return (
    <>
      <PageTitle aside={lastContext && <Tag tone={lastContext.percent > 60 ? 'warn' : 'neutral'}>Context {lastContext.percent}%</Tag>}>
        {threadId}
      </PageTitle>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        <div style={{ maxWidth: 820, margin: '0 auto', padding: '24px 32px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {loadError && <Helper tone="bad">Could not load this thread: {loadError}</Helper>}
          {!loadError && messages.length === 0 && !turn && (
            <Helper>New thread. Ask a question below. It appears in the thread list once answered.</Helper>
          )}

          {messages.map((m, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {m.events && <Steps events={m.events} running={false} />}
              <Bubble role={m.role}>
                {m.role === 'assistant' ? <div className="ra-md"><ReactMarkdown>{m.content}</ReactMarkdown></div> : m.content}
              </Bubble>
              {m.summary_id && (
                <div style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                  <Tag>summarized · {m.summary_id}</Tag>
                </div>
              )}
            </div>
          ))}

          {turn && (
            <>
              <Bubble role="user">{turn.query}</Bubble>
              <Steps events={turn.events} running={running} />
              {turn.error && <Helper tone="bad">{turn.error}</Helper>}
            </>
          )}
          <div ref={bottom} />
        </div>
      </div>

      <div style={{ borderTop: '1px solid var(--line-soft)', background: 'var(--bg)' }}>
        <div style={{ maxWidth: 820, margin: '0 auto', padding: '14px 32px 18px', display: 'flex', gap: 10, alignItems: 'flex-end' }}>
          <Textarea
            rows={2}
            value={draft}
            placeholder="Ask a research question. Enter sends, Shift+Enter adds a line."
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            disabled={running}
            aria-label="Question"
          />
          <Button onClick={ask} disabled={!draft.trim()} busy={running}>
            {!running && <Send size={14} />} Send
          </Button>
        </div>
      </div>
    </>
  )
}

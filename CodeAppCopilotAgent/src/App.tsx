import { useRef, useState } from 'react'
import { MicrosoftCopilotStudioService } from './generated/services/MicrosoftCopilotStudioService'
import './App.css'

const AGENT_NAME = import.meta.env.VITE_AGENT_NAME as string
const NOTIFICATION_URL = import.meta.env.VITE_NOTIFICATION_URL as string

type Role = 'user' | 'agent'
interface Message {
  role: Role
  text: string
  rawResponse?: Record<string, unknown>  // stored for debug tracing
}

function extractReply(data: Record<string, unknown>): string {
  // Try every known casing variant the SDK may return
  const candidates = [
    data?.lastResponse,
    data?.LastResponse,
    (data?.responses as string[])?.[0],
    (data?.Responses as string[])?.[0],
    data?.text,
    data?.Text,
    data?.message,
    data?.Message,
    data?.output,
    data?.Output,
    data?.value,
  ]
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim()
  }
  return 'No response received.'
}

function extractConversationId(data: Record<string, unknown>): string | undefined {
  const candidates = [data?.conversationId, data?.ConversationId, data?.conversation_id]
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim()
  }
  return undefined
}

function App() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [conversationId, setConversationId] = useState<string | undefined>(undefined)
  const [showDebug, setShowDebug] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  async function sendMessage() {
    const text = input.trim()
    if (!text || loading) return

    setMessages(prev => [...prev, { role: 'user', text }])
    setInput('')
    setLoading(true)

    console.group(`[CopilotChat] Turn — agent: ${AGENT_NAME}`)
    console.log('Method: ExecuteCopilotAsyncV2 (required per MS docs — only supported method)')
    console.log('Input:', text)
    console.log('ConversationId (outgoing):', conversationId ?? '(none — first turn)')
    console.log('Request body:', { message: text, notificationUrl: NOTIFICATION_URL, agentName: AGENT_NAME })

    try {
      // ExecuteCopilotAsyncV2 is the only supported method per MS docs:
      // https://learn.microsoft.com/en-us/power-apps/developer/code-apps/how-to/connect-to-copilot-studio
      // Body must include: message, notificationUrl (placeholder), agentName
      // ExecuteCopilotAsync (V1) returns 501; ExecuteCopilot is fire-and-forget only.
      const result = await MicrosoftCopilotStudioService.ExecuteCopilotAsyncV2(
        AGENT_NAME,
        { message: text, notificationUrl: NOTIFICATION_URL, agentName: AGENT_NAME },
        conversationId,
      )

      console.log('Raw result object:', result)
      console.log('result.data:', result.data)

      const data = result.data as unknown as Record<string, unknown>
      console.log('data keys:', data ? Object.keys(data) : 'null/undefined')
      console.log('data (full):', JSON.stringify(data, null, 2))

      const reply = extractReply(data)
      const newConvId = extractConversationId(data)

      console.log('Extracted reply:', reply)
      console.log('ConversationId (incoming):', newConvId ?? '(none)')
      console.groupEnd()

      if (newConvId) setConversationId(newConvId)
      setMessages(prev => [...prev, { role: 'agent', text: reply, rawResponse: data }])
    } catch (err) {
      const errMsg = String(err)
      // Network errors (CORS, failed fetch) typically show as generic TypeError or "0"
      const isNetwork = errMsg.toLowerCase().includes('cors')
        || errMsg.toLowerCase().includes('network')
        || errMsg.toLowerCase().includes('failed to fetch')
        || errMsg === 'Error: 0'
      console.error('[CopilotChat] Error:', err)
      if (isNetwork) {
        console.error(
          'Network/CORS hint — checklist:\n' +
          '  1. Is the agent published in Copilot Studio?\n' +
          '  2. Run: pac connection list — confirm shared_microsoftcopilotstudio connection exists\n' +
          '  3. Run: pac code add-data-source -a shared_microsoftcopilotstudio -c <connectionId>\n' +
          '  4. Redeploy: pac code push'
        )
      }
      console.groupEnd()
      setMessages(prev => [...prev, {
        role: 'agent',
        text: isNetwork
          ? 'Network error — check browser console for the checklist.'
          : `Error: ${errMsg}`,
      }])
    } finally {
      setLoading(false)
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') sendMessage()
  }

  return (
    <div className="chat-container">
      <div className="chat-header">
        <span>Copilot Studio Chat</span>
        <span className="chat-header-agent">{AGENT_NAME}</span>
        <button
          className={`chat-debug-toggle ${showDebug ? 'chat-debug-toggle--on' : ''}`}
          onClick={() => setShowDebug(v => !v)}
          title="Toggle raw response debug panel"
        >
          Debug
        </button>
      </div>

      <div className="chat-messages">
        {messages.length === 0 && (
          <p className="chat-empty">Send a message to start the conversation.</p>
        )}
        {messages.map((msg, i) => (
          <div key={i}>
            <div className={`chat-bubble chat-bubble--${msg.role}`}>
              {msg.text}
            </div>
            {showDebug && msg.role === 'agent' && msg.rawResponse && (
              <pre className="chat-debug-raw">
                {JSON.stringify(msg.rawResponse, null, 2)}
              </pre>
            )}
          </div>
        ))}
        {loading && (
          <div className="chat-bubble chat-bubble--agent chat-bubble--thinking">
            Thinking&hellip;
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {conversationId && (
        <div className="chat-convid">
          Conv ID: {conversationId}
        </div>
      )}

      <div className="chat-input-row">
        <input
          className="chat-input"
          type="text"
          placeholder="Type a message..."
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={loading}
        />
        <button className="chat-send" onClick={sendMessage} disabled={loading || !input.trim()}>
          Send
        </button>
      </div>
    </div>
  )
}

export default App

import { useEffect, useRef } from 'react'
import { useChatStore } from '../../stores/chatStore'
import MessageBubble from './MessageBubble'
import { Bot, Sparkles } from 'lucide-react'

export default function MessageList() {
  const { activeConvId, messages, isStreaming } = useChatStore()
  const bottomRef = useRef<HTMLDivElement>(null)
  const msgs = activeConvId ? (messages[activeConvId] ?? []) : []

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs.length, isStreaming])

  if (!activeConvId) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
        <div className="w-14 h-14 bg-surface-800 rounded-2xl flex items-center justify-center mb-4 border border-surface-700">
          <Bot size={28} className="text-accent-400" />
        </div>
        <h2 className="text-xl font-semibold text-white mb-2">LocalChat AI</h2>
        <p className="text-gray-500 text-sm max-w-sm">
          A private AI assistant running on your own hardware.
          Start a new conversation or select one from the sidebar.
        </p>
        <div className="flex flex-wrap gap-2 mt-6 justify-center">
          {[
            'Explain how RAG works',
            'Write a Python web scraper',
            'Summarise this document',
            'What can you help with?',
          ].map((hint) => (
            <button
              key={hint}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 bg-surface-800 border border-surface-700
                         text-gray-400 hover:text-white hover:border-accent-500 rounded-lg transition-colors"
            >
              <Sparkles size={11} />
              {hint}
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (msgs.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <p className="text-gray-600 text-sm">Send your first message to start the conversation.</p>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
      {msgs.map((msg) => (
        <MessageBubble key={msg.id} message={msg} />
      ))}
      <div ref={bottomRef} />
    </div>
  )
}

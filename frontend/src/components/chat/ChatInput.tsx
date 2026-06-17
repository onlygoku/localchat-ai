import { useState, useRef, KeyboardEvent } from 'react'
import { Send, Paperclip, ChevronDown, ChevronUp, Database, Thermometer } from 'lucide-react'
import { useChatStore } from '../../stores/chatStore'
import { clsx } from 'clsx'

export default function ChatInput() {
  const [text, setText] = useState('')
  const [showOptions, setShowOptions] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const { sendMessage, isStreaming, useRag, setUseRag, temperature, setTemperature } = useChatStore()

  function autoResize() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
  }

  async function handleSend() {
    if (!text.trim() || isStreaming) return
    const msg = text.trim()
    setText('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    await sendMessage(msg)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="border-t border-surface-700 bg-surface-900 px-4 py-3">
      {/* Options panel */}
      {showOptions && (
        <div className="mb-3 p-3 bg-surface-800 border border-surface-700 rounded-xl flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <div
              onClick={() => setUseRag(!useRag)}
              className={clsx(
                'w-8 h-4.5 rounded-full relative transition-colors duration-200 cursor-pointer',
                useRag ? 'bg-accent-500' : 'bg-surface-600'
              )}
              style={{ height: '18px', width: '32px' }}
            >
              <div className={clsx(
                'absolute top-0.5 w-3.5 h-3.5 bg-white rounded-full shadow transition-transform duration-200',
                useRag ? 'translate-x-4' : 'translate-x-0.5'
              )} />
            </div>
            <Database size={13} className="text-gray-400" />
            <span className="text-gray-400 text-xs">Use RAG</span>
          </label>

          <div className="flex items-center gap-2">
            <Thermometer size={13} className="text-gray-400" />
            <span className="text-xs text-gray-400">Temperature: {temperature.toFixed(1)}</span>
            <input
              type="range" min="0" max="2" step="0.1"
              value={temperature}
              onChange={(e) => setTemperature(parseFloat(e.target.value))}
              className="w-24 accent-indigo-500"
            />
          </div>
        </div>
      )}

      {/* Input row */}
      <div className="flex items-end gap-2">
        <div className="flex-1 relative bg-surface-800 border border-surface-700 rounded-xl
                        focus-within:border-accent-500 focus-within:ring-1 focus-within:ring-accent-500
                        transition-all duration-150">
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => { setText(e.target.value); autoResize() }}
            onKeyDown={handleKeyDown}
            placeholder="Message LocalChat AI…"
            rows={1}
            disabled={isStreaming}
            className="w-full bg-transparent resize-none px-4 py-3 text-sm text-gray-100
                       placeholder:text-gray-600 focus:outline-none max-h-[200px] pr-10"
          />
          <button
            onClick={() => setShowOptions((v) => !v)}
            className="absolute right-3 bottom-3 text-gray-600 hover:text-gray-400"
          >
            {showOptions ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        </div>

        <button
          onClick={handleSend}
          disabled={!text.trim() || isStreaming}
          className={clsx(
            'w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-all duration-150',
            text.trim() && !isStreaming
              ? 'bg-accent-500 hover:bg-accent-600 text-white'
              : 'bg-surface-700 text-gray-600 cursor-not-allowed'
          )}
        >
          <Send size={15} />
        </button>
      </div>

      <p className="text-center text-[10px] text-gray-700 mt-2">
        LocalChat AI — local inference, your data stays private
      </p>
    </div>
  )
}

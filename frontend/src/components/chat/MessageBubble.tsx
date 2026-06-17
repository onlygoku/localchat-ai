import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { Bot, User, Copy, Check, FileText } from 'lucide-react'
import { useState } from 'react'
import { clsx } from 'clsx'
import type { Message } from '../../types'

interface Props {
  message: Message
}

export default function MessageBubble({ message }: Props) {
  const isUser = message.role === 'user'
  const [copied, setCopied] = useState(false)

  function copyContent() {
    navigator.clipboard.writeText(message.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className={clsx('flex gap-3 group', isUser && 'flex-row-reverse')}>
      {/* Avatar */}
      <div className={clsx(
        'w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5',
        isUser ? 'bg-accent-500' : 'bg-surface-700 border border-surface-600'
      )}>
        {isUser
          ? <User size={14} className="text-white" />
          : <Bot size={14} className="text-accent-400" />}
      </div>

      {/* Content */}
      <div className={clsx('flex-1 max-w-[85%]', isUser && 'flex flex-col items-end')}>
        <div className={clsx(
          'rounded-2xl px-4 py-3 text-sm',
          isUser
            ? 'bg-accent-500 text-white rounded-tr-sm'
            : 'bg-surface-800 text-gray-100 rounded-tl-sm border border-surface-700'
        )}>
          {isUser ? (
            <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
          ) : (
            <div className={clsx(
              'prose prose-sm prose-invert max-w-none',
              message.streaming && !message.content && 'streaming-cursor'
            )}>
              {message.content ? (
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    code({ node, inline, className, children, ...props }: any) {
                      const match = /language-(\w+)/.exec(className || '')
                      return !inline && match ? (
                        <SyntaxHighlighter
                          style={oneDark}
                          language={match[1]}
                          PreTag="div"
                          customStyle={{
                            margin: '0.75rem 0',
                            borderRadius: '0.5rem',
                            fontSize: '0.8rem',
                            border: '1px solid #2c2c2e',
                          }}
                          {...props}
                        >
                          {String(children).replace(/\n$/, '')}
                        </SyntaxHighlighter>
                      ) : (
                        <code className={className} {...props}>{children}</code>
                      )
                    },
                    table({ children }) {
                      return (
                        <div className="overflow-x-auto my-3">
                          <table className="border-collapse w-full text-xs">{children}</table>
                        </div>
                      )
                    },
                    th({ children }) {
                      return <th className="border border-surface-600 px-2 py-1 bg-surface-700 text-left font-medium">{children}</th>
                    },
                    td({ children }) {
                      return <td className="border border-surface-600 px-2 py-1">{children}</td>
                    },
                  }}
                >
                  {message.content}
                </ReactMarkdown>
              ) : (
                <span className="streaming-cursor" />
              )}
            </div>
          )}
        </div>

        {/* Sources */}
        {!isUser && message.sources?.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {message.sources.map((s, i) => (
              <span
                key={i}
                className="flex items-center gap-1 text-[10px] text-gray-500 bg-surface-800
                           border border-surface-700 px-2 py-0.5 rounded-full"
              >
                <FileText size={9} />
                {s.filename}{s.page != null ? ` p.${s.page}` : ''}
              </span>
            ))}
          </div>
        )}

        {/* Copy button (assistant only) */}
        {!isUser && message.content && !message.streaming && (
          <button
            onClick={copyContent}
            className="mt-1.5 opacity-0 group-hover:opacity-100 flex items-center gap-1
                       text-[10px] text-gray-600 hover:text-gray-400 transition-all"
          >
            {copied ? <Check size={11} /> : <Copy size={11} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        )}
      </div>
    </div>
  )
}

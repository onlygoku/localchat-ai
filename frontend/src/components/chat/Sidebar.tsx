import { useEffect, useState } from 'react'
import { Plus, MessageSquare, Trash2, Bot, LogOut, FileText, Edit2, Check, X } from 'lucide-react'
import { clsx } from 'clsx'
import { formatDistanceToNow } from 'date-fns'
import { useChatStore } from '../../stores/chatStore'
import { useAuthStore } from '../../stores/authStore'
import { modelsApi } from '../../utils/api'
import type { OllamaModel } from '../../types'
import DocumentsPanel from './DocumentsPanel'

export default function Sidebar() {
  const {
    conversations, activeConvId, selectedModel,
    loadConversations, createConversation, deleteConversation,
    selectConversation, renameConversation, setModel,
  } = useChatStore()
  const { user, logout } = useAuthStore()

  const [models, setModels] = useState<OllamaModel[]>([])
  const [showDocs, setShowDocs] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editTitle, setEditTitle] = useState('')

  useEffect(() => {
    loadConversations()
    modelsApi.list().then((r) => setModels(r.data)).catch(() => {})
  }, [])

  function startEdit(id: number, title: string) {
    setEditingId(id)
    setEditTitle(title)
  }

  async function commitEdit(id: number) {
    if (editTitle.trim()) await renameConversation(id, editTitle.trim())
    setEditingId(null)
  }

  return (
    <>
      <aside className="w-64 flex-shrink-0 bg-surface-900 border-r border-surface-700 flex flex-col h-full">
        {/* Header */}
        <div className="p-3 border-b border-surface-700">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-7 h-7 bg-accent-500 rounded-lg flex items-center justify-center flex-shrink-0">
              <Bot size={14} className="text-white" />
            </div>
            <span className="font-semibold text-sm text-white">LocalChat AI</span>
          </div>
          <button
            onClick={() => createConversation()}
            className="btn-primary w-full flex items-center gap-2 justify-center py-2"
          >
            <Plus size={15} />
            New chat
          </button>
        </div>

        {/* Model selector */}
        <div className="px-3 pt-3">
          <label className="block text-xs font-medium text-gray-500 mb-1">Model</label>
          <select
            value={selectedModel}
            onChange={(e) => setModel(e.target.value)}
            className="input-base text-xs py-1.5"
          >
            {models.length === 0 && (
              <option value="llama3">llama3 (default)</option>
            )}
            {models.map((m) => (
              <option key={m.name} value={m.name}>{m.name}</option>
            ))}
          </select>
        </div>

        {/* Conversations */}
        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
          {conversations.length === 0 && (
            <p className="text-gray-600 text-xs px-2 py-4 text-center">No conversations yet</p>
          )}
          {conversations.map((conv) => (
            <div
              key={conv.id}
              className={clsx(
                'group relative flex items-center gap-2 px-2 py-2 rounded-lg cursor-pointer transition-colors',
                activeConvId === conv.id
                  ? 'bg-surface-700 text-white'
                  : 'text-gray-400 hover:bg-surface-800 hover:text-gray-200'
              )}
              onClick={() => selectConversation(conv.id)}
            >
              <MessageSquare size={14} className="flex-shrink-0 opacity-60" />

              {editingId === conv.id ? (
                <div className="flex items-center gap-1 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                  <input
                    autoFocus
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitEdit(conv.id)
                      if (e.key === 'Escape') setEditingId(null)
                    }}
                    className="flex-1 bg-surface-800 text-white text-xs px-1.5 py-0.5 rounded border border-accent-500 outline-none min-w-0"
                  />
                  <button onClick={() => commitEdit(conv.id)} className="text-green-400 hover:text-green-300 flex-shrink-0">
                    <Check size={12} />
                  </button>
                  <button onClick={() => setEditingId(null)} className="text-gray-500 hover:text-gray-300 flex-shrink-0">
                    <X size={12} />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate">{conv.title}</p>
                    <p className="text-[10px] text-gray-600 mt-0.5">
                      {formatDistanceToNow(new Date(conv.updated_at), { addSuffix: true })}
                    </p>
                  </div>
                  <div className="hidden group-hover:flex items-center gap-0.5 flex-shrink-0">
                    <button
                      onClick={(e) => { e.stopPropagation(); startEdit(conv.id, conv.title) }}
                      className="p-1 text-gray-500 hover:text-gray-300 rounded"
                    >
                      <Edit2 size={11} />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteConversation(conv.id) }}
                      className="p-1 text-gray-500 hover:text-red-400 rounded"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="p-3 border-t border-surface-700 space-y-1">
          <button
            onClick={() => setShowDocs(true)}
            className="btn-ghost w-full flex items-center gap-2 text-xs"
          >
            <FileText size={14} />
            Documents / RAG
          </button>
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 bg-accent-500/20 rounded-full flex items-center justify-center">
                <span className="text-accent-400 text-[10px] font-semibold">
                  {user?.username?.[0]?.toUpperCase()}
                </span>
              </div>
              <span className="text-xs text-gray-400 truncate max-w-[90px]">{user?.username}</span>
            </div>
            <button onClick={logout} className="text-gray-600 hover:text-gray-300 p-1 rounded">
              <LogOut size={13} />
            </button>
          </div>
        </div>
      </aside>

      {showDocs && <DocumentsPanel onClose={() => setShowDocs(false)} />}
    </>
  )
}

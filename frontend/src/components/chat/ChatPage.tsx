import Sidebar from './Sidebar'
import MessageList from './MessageList'
import ChatInput from './ChatInput'
import { useChatStore } from '../../stores/chatStore'

export default function ChatPage() {
  const { activeConvId, conversations } = useChatStore()

  return (
    <div className="flex h-screen overflow-hidden bg-surface-950">
      <Sidebar />

      {/* Main panel */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Conversation header */}
        {activeConvId && (
          <header className="flex-shrink-0 px-6 py-3 border-b border-surface-700 bg-surface-900">
            <h2 className="text-sm font-medium text-gray-300 truncate">
              {conversations.find((c) => c.id === activeConvId)?.title ?? 'Conversation'}
            </h2>
          </header>
        )}

        <MessageList />
        <ChatInput />
      </main>
    </div>
  )
}

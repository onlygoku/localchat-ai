import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '../types'
import { authApi } from '../utils/api'

interface AuthState {
  user: User | null
  token: string | null
  isLoading: boolean
  login: (username: string, password: string) => Promise<void>
  register: (username: string, email: string, password: string) => Promise<void>
  logout: () => void
  fetchMe: () => Promise<void>
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isLoading: false,

      login: async (username, password) => {
        set({ isLoading: true })
        try {
          const res = await authApi.login(username, password)
          const { access_token, user_id, username: uname } = res.data
          localStorage.setItem('token', access_token)
          set({ token: access_token, user: { id: user_id, username: uname, email: '' } })
          // Fetch full user info
          await get().fetchMe()
        } finally {
          set({ isLoading: false })
        }
      },

      register: async (username, email, password) => {
        set({ isLoading: true })
        try {
          await authApi.register(username, email, password)
          await get().login(username, password)
        } finally {
          set({ isLoading: false })
        }
      },

      logout: () => {
        localStorage.removeItem('token')
        set({ user: null, token: null })
      },

      fetchMe: async () => {
        try {
          const res = await authApi.me()
          set({ user: res.data })
        } catch {
          get().logout()
        }
      },
    }),
    {
      name: 'auth',
      partialize: (s) => ({ token: s.token }),
    }
  )
)

// services/auth.ts — OAuth code exchange with backend via /api proxy.
import { api } from './api'
import type { User } from '../types'

export const sendAuthCode = async (code: string, endpoint: '/sourcelogin' | '/destinationlogin'): Promise<User> => {
  const data = await api.post<{ success: boolean; user: User }>(endpoint, { code })
  return data.user
}

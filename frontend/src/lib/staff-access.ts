import type { Conversation, User } from '@/types'

export interface DemoCredential {
  salt: string
  verifier: string
}

export type EmployeeDetails = Pick<User, 'name' | 'email' | 'role' | 'channels' | 'canApproveSlips'>

export function normalizeStaffEmail(email: string) {
  return email.trim().toLowerCase()
}

export function canHandleChannel(user: User, channel: Conversation['channel']) {
  return user.status === 'Active' && (
    user.role === 'Admin' || user.channels.includes('Both') ||
    user.channels.includes(channel === 'whatsapp' ? 'WhatsApp' : 'Website')
  )
}

export function canApproveElectronicSlip(user: User | null) {
  return user?.status === 'Active' && (user.role === 'Admin' || user.canApproveSlips === true)
}

export async function demoPasswordVerifier(password: string, salt: string) {
  const text = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: text.encode(salt), iterations: 120_000, hash: 'SHA-256' }, key, 256)
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function createDemoCredential(password: string): Promise<DemoCredential> {
  const salt = crypto.randomUUID()
  return { salt, verifier: await demoPasswordVerifier(password, salt) }
}

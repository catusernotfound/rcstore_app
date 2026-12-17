import type { Banner, Category, Enquiry, Product, StoreSettings } from './types'

/**
 * Lightweight read-only access for the public storefront. It talks to Supabase's REST endpoint directly,
 * so customers do not download the (much larger) Supabase client library — that only loads in the admin.
 */
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '')
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

export const isSupabaseConfigured = Boolean(url && key)

class ApiError extends Error {
  status: number
  code?: string
  constructor(message: string, status: number, code?: string) { super(message); this.status = status; this.code = code }
}

async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!url || !key) throw new Error('The store database is not connected yet.')
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) },
  })
  const text = await response.text()
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    let code: string | undefined
    try { const body = JSON.parse(text) as { message?: string; code?: string }; message = body.message || message; code = body.code } catch { /* keep default */ }
    throw new ApiError(message, response.status, code)
  }
  return (text ? JSON.parse(text) : undefined) as T
}

export const fetchProducts = () =>
  isSupabaseConfigured ? rest<Product[]>('products?select=*&is_active=eq.true&order=created_at.desc') : Promise.resolve([])

export const fetchBanners = () =>
  isSupabaseConfigured ? rest<Banner[]>('banners?select=*&order=created_at.desc') : Promise.resolve([])

export const fetchCategories = () =>
  isSupabaseConfigured ? rest<Category[]>('categories?select=*&order=sort_order.asc,name.asc') : Promise.resolve([])

export async function fetchSettings(): Promise<Partial<StoreSettings> | null> {
  if (!isSupabaseConfigured) return null
  const rows = await rest<Partial<StoreSettings>[]>('store_settings?select=*&id=eq.1')
  return rows[0] ?? null
}

export async function submitEnquiry(enquiry: Omit<Enquiry, 'id' | 'created_at'>): Promise<void> {
  if (!isSupabaseConfigured) throw new Error('Enquiry form is unavailable until the store database is connected.')
  await rest<void>('enquiries', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(enquiry) })
}

import { createClient } from '@supabase/supabase-js'
import { prepareImage } from './image'
import type { Banner, Category, Enquiry, Product, ProductInput, StoreSettings } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase = url && key ? createClient(url, key) : null
export const isSupabaseConfigured = Boolean(supabase)

export async function fetchProducts(): Promise<Product[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('products').select('*').eq('is_active', true).order('created_at', { ascending: false })
  if (error) throw error
  return data as Product[]
}

export async function saveProduct(product: ProductInput, id?: string): Promise<Product> {
  if (!supabase) throw new Error('Add your Supabase URL and anon key to enable product management.')
  const query = id
    ? supabase.from('products').update(product).eq('id', id).select().single()
    : supabase.from('products').insert(product).select().single()
  const { data, error } = await query
  if (error) throw error
  return data as Product
}

export async function deleteProduct(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { error } = await supabase.from('products').delete().eq('id', id)
  if (error) throw error
}

export async function uploadProductImage(original: File): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const file = await prepareImage(original)
  const extension = file.name.split('.').pop() || 'jpg'
  const path = `${crypto.randomUUID()}.${extension}`
  const { error } = await supabase.storage.from('product-images').upload(path, file, { upsert: false, cacheControl: '31536000' })
  if (error) throw error
  return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
}

/** Quick edits from the product list (stock, hide/show) without opening the full form. */
export async function updateProductFields(id: string, patch: Partial<ProductInput>): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { error } = await supabase.from('products').update(patch).eq('id', id)
  if (error) throw error
}

export async function fetchCategories(): Promise<Category[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('categories').select('*').order('sort_order').order('name')
  if (error) throw error
  return data as Category[]
}

export async function addCategory(name: string, sortOrder: number): Promise<Category> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data, error } = await supabase.from('categories').insert({ name, sort_order: sortOrder }).select().single()
  if (error) throw error
  return data as Category
}

export async function renameCategory(id: string, oldName: string, newName: string): Promise<Category> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data, error } = await supabase.from('categories').update({ name: newName }).eq('id', id).select().single()
  if (error) throw error
  const { error: productError } = await supabase.from('products').update({ category: newName }).eq('category', oldName)
  if (productError) throw productError
  return data as Category
}

export async function deleteCategory(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) throw error
}

export async function fetchBanners(): Promise<Banner[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('banners').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return data as Banner[]
}

export async function saveBanner(banner: Omit<Banner, 'id'>): Promise<Banner> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data, error } = await supabase.from('banners').insert(banner).select().single()
  if (error) throw error
  return data as Banner
}

export async function fetchEnquiries(): Promise<Enquiry[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('enquiries').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return data as Enquiry[]
}

export async function submitEnquiry(enquiry: Omit<Enquiry, 'id' | 'created_at'>): Promise<void> {
  if (!supabase) throw new Error('Enquiry form is unavailable until Supabase is configured.')
  const { error } = await supabase.from('enquiries').insert(enquiry)
  if (error) throw error
}

export async function fetchSettings(): Promise<Partial<StoreSettings> | null> {
  if (!supabase) return null
  const { data, error } = await supabase.from('store_settings').select('*').eq('id', 1).maybeSingle()
  if (error) throw error
  return data as Partial<StoreSettings> | null
}

export async function saveSettings(settings: StoreSettings): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { error } = await supabase.from('store_settings').upsert({ id: 1, ...settings, updated_at: new Date().toISOString() })
  if (error) throw error
}

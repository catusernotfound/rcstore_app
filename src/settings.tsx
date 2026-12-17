import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { fetchSettings, isSupabaseConfigured } from './publicApi'
import type { StoreSettings } from './types'

/** What the site shows until the owner changes something (identical to the original hardcoded text). */
export const DEFAULT_SETTINGS: StoreSettings = {
  whatsapp_number: ((import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) || '').replace(/\D/g, ''),
  phone: '',
  address: 'Haroonabad, Punjab\nPakistan',
  maps_link: '',
  opening_hours: '',
  tiktok_handle: 'rc.store68',
  hero_title: 'ELEVATE YOUR\nEVERYDAY STYLE.',
  hero_subtitle: "Discover premium men's fashion at RC STORE.",
  announcement: '',
}

// Settings that must never be blank on the live site fall back to the default; the rest may be empty (= hidden).
const REQUIRED: (keyof StoreSettings)[] = ['whatsapp_number', 'address', 'tiktok_handle', 'hero_title', 'hero_subtitle']

function merge(stored: Partial<StoreSettings> | null): StoreSettings {
  const result = { ...DEFAULT_SETTINGS }
  if (!stored) return result
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof StoreSettings)[]) {
    const value = stored[key]
    if (typeof value !== 'string') continue
    result[key] = REQUIRED.includes(key) ? value || DEFAULT_SETTINGS[key] : value
  }
  return result
}

export const tiktokUrl = (handle: string) => `https://www.tiktok.com/@${handle.replace(/^@/, '')}`
export const mapsUrl = (settings: StoreSettings) =>
  settings.maps_link || `https://maps.google.com/?q=${encodeURIComponent(`RC STORE ${settings.address.replace(/\s*\n\s*/g, ' ')}`)}`

type SettingsContextValue = {
  settings: StoreSettings
  /** 'missing' = the settings table has not been created yet (run the latest schema.sql). */
  status: 'loading' | 'ready' | 'missing'
  save: (next: StoreSettings) => Promise<void>
}

const SettingsContext = createContext<SettingsContextValue>({ settings: DEFAULT_SETTINGS, status: 'ready', save: async () => undefined })

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS)
  const [status, setStatus] = useState<SettingsContextValue['status']>(isSupabaseConfigured ? 'loading' : 'ready')

  useEffect(() => {
    if (!isSupabaseConfigured) return
    fetchSettings()
      .then((stored) => { setSettings(merge(stored)); setStatus('ready') })
      .catch(() => setStatus('missing'))
  }, [])

  const save = useCallback(async (next: StoreSettings) => {
    const { saveSettings } = await import('./supabase') // admin-only code: loaded on demand
    await saveSettings(next)
    setSettings(merge(next))
    setStatus('ready')
  }, [])

  const value = useMemo(() => ({ settings, status, save }), [settings, status, save])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export const useSettings = () => useContext(SettingsContext)

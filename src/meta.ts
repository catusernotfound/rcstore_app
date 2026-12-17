import { useEffect } from 'react'
import { tiktokUrl } from './settings'
import type { StoreSettings } from './types'

const DEFAULT_DESCRIPTION = "Discover premium men's fashion, winter layers, and everyday essentials at RC STORE in Haroonabad, Pakistan."

function upsertMeta(attribute: 'name' | 'property', key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`)
  if (!tag) { tag = document.createElement('meta'); tag.setAttribute(attribute, key); document.head.appendChild(tag) }
  tag.setAttribute('content', content)
}

/** Gives every page its own browser-tab title and search/share text (and optional structured data for Google). */
export function usePageMeta(title: string, description: string = DEFAULT_DESCRIPTION, jsonLd: object | null = null) {
  const structured = jsonLd ? JSON.stringify(jsonLd) : ''
  useEffect(() => {
    document.title = title
    upsertMeta('name', 'description', description)
    upsertMeta('property', 'og:title', title)
    upsertMeta('property', 'og:description', description)
    let script: HTMLScriptElement | null = null
    if (structured) {
      script = document.createElement('script')
      script.type = 'application/ld+json'
      script.text = structured
      document.head.appendChild(script)
    }
    return () => { script?.remove() }
  }, [title, description, structured])
}

/** Tells Google this is a local clothing shop (name, address, phone, TikTok). */
export function useStoreSchema(settings: StoreSettings) {
  const structured = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ClothingStore',
    name: 'RC STORE',
    description: DEFAULT_DESCRIPTION,
    url: typeof window === 'undefined' ? undefined : window.location.origin,
    address: { '@type': 'PostalAddress', streetAddress: settings.address.replace(/\s*\n\s*/g, ', '), addressCountry: 'PK' },
    telephone: settings.phone || (settings.whatsapp_number ? `+${settings.whatsapp_number}` : undefined),
    sameAs: [tiktokUrl(settings.tiktok_handle)],
  })
  useEffect(() => {
    let script = document.getElementById('store-jsonld') as HTMLScriptElement | null
    if (!script) { script = document.createElement('script'); script.id = 'store-jsonld'; script.type = 'application/ld+json'; document.head.appendChild(script) }
    script.text = structured
  }, [structured])
}

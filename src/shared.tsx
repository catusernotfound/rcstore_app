import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import type { Product } from './types'

export const money = (value: number) => `Rs ${new Intl.NumberFormat('en-PK').format(value)}`

/** Turns any thrown value (including Supabase errors, which are plain objects) into readable text. */
export function errMsg(caught: unknown, fallback: string): string {
  let message = ''
  if (caught instanceof Error) message = caught.message
  else if (caught && typeof caught === 'object' && 'message' in caught) message = String((caught as { message: unknown }).message)
  if (!message) return fallback
  if (/is_new|is_featured|categories|store_settings/i.test(message)) {
    message += ' — open the Supabase SQL Editor and run the latest supabase/schema.sql once to finish the update.'
  }
  return message
}

/** Products the owner ticked "New arrival" on; if none are ticked, fall back to the newest few. */
export function pickNewArrivals(products: Product[]): Product[] {
  const flagged = products.filter((product) => product.is_new)
  return flagged.length ? flagged : products.slice(0, 6)
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className={`brand ${light ? 'brand-light' : ''}`} aria-label="RC Store home">
      <span className="brand-monogram">RC</span>
      <span className="brand-name">STORE<span>HAROONABAD · PAKISTAN</span></span>
    </Link>
  )
}

/** Renders text typed in a settings box, turning each new line into a line break. */
export function Lines({ text }: { text: string }) {
  const parts = text.split('\n').map((part) => part.trim()).filter(Boolean)
  return <>{parts.map((part, index) => <Fragment key={index}>{index > 0 && <br />}{part}</Fragment>)}</>
}

/** Pakistani numbers are often typed as 03xx…; WhatsApp links need the 92 country code. */
export function whatsappDigits(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith('00')) return digits.slice(2)
  if (digits.startsWith('0')) return `92${digits.slice(1)}`
  return digits
}

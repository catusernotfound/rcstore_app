import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import {
  ArrowLeft, ArrowRight, Camera, Check, Copy, Eye, EyeOff, MessageCircle, Minus, Pencil, Plus, Search,
  ShieldCheck, Trash2, X,
} from 'lucide-react'
import { defaultCategories, editorialImages } from './data'
import {
  addCategory, deleteCategory, deleteProduct, isSupabaseConfigured, renameCategory, saveProduct, supabase,
  updateProductFields, uploadProductImage,
} from './supabase'
import type { Banner, Category, Enquiry, Product, ProductInput, StoreSettings } from './types'
import { Logo, errMsg, money, whatsappDigits } from './shared'
import { useSettings } from './settings'
import { usePageMeta } from './meta'

const MAX_PHOTOS = 8
const LOW_STOCK = 3

const baseSlug = (text: string) =>
  text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
const randomBit = () => Math.random().toString(36).slice(2, 6)
const isUniqueViolation = (caught: unknown) =>
  Boolean(caught && typeof caught === 'object' && (caught as { code?: string }).code === '23505')

const DAY = 24 * 60 * 60 * 1000
const UI_KEY = 'rc-admin-ui'
type AdminTab = 'products' | 'categories' | 'banners' | 'settings' | 'enquiries'
type PendingEditor = { mode: 'new' | 'edit' | 'copy'; id?: string } | null

function readJson<T>(key: string): (T & { ts: number }) | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as T & { ts: number }
    if (!parsed || typeof parsed.ts !== 'number' || Date.now() - parsed.ts > DAY) { localStorage.removeItem(key); return null }
    return parsed
  } catch { return null }
}
const writeJson = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify({ ts: Date.now(), ...(value as object) })) } catch { /* storage full or blocked */ } }
const removeKey = (key: string) => { try { localStorage.removeItem(key) } catch { /* ignore */ } }

/** Keeps the same session object when only the token was refreshed, so the dashboard does not reload. */
const keepSession = (previous: Session | null, next: Session) => (previous && previous.user.id === next.user.id ? previous : next)

type Fields = {
  name: string; category: string; description: string; price: string; compareAt: string; sizes: string; colors: string
  stock: string; active: boolean; isNew: boolean; featured: boolean; images: string[]
}

function baseFields(product: Product | null, template: Product | null, categoryNames: string[]): Fields {
  const source = product ?? template
  return {
    name: product ? product.name : template ? `${template.name} (copy)` : '',
    category: source?.category || categoryNames[0] || '',
    description: source?.description || '',
    price: source ? String(source.price) : '',
    compareAt: source?.compare_at_price ? String(source.compare_at_price) : '',
    sizes: source?.sizes.join(', ') || '',
    colors: source?.colors.join(', ') || '',
    stock: String(source?.stock ?? 0),
    active: source?.is_active ?? true,
    isNew: source?.is_new ?? true,
    featured: source?.is_featured ?? false,
    images: source?.images || [],
  }
}

function StockStepper({ value, onChange }: { value: number; onChange: (next: number) => void }) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  function commit() {
    if (draft === '') { setDraft(String(value)); return }
    const next = Math.max(0, Math.floor(Number(draft)))
    if (next !== value) onChange(next)
    else setDraft(String(value))
  }
  return (
    <div className="stepper">
      <button type="button" onClick={() => onChange(Math.max(0, value - 1))} disabled={value <= 0} aria-label="One less in stock"><Minus size={16} /></button>
      <input
        inputMode="numeric"
        pattern="[0-9]*"
        value={draft}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))}
        onBlur={commit}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
        aria-label="Stock quantity"
      />
      <button type="button" onClick={() => onChange(value + 1)} aria-label="One more in stock"><Plus size={16} /></button>
    </div>
  )
}

export default function Admin() {
  usePageMeta('Store dashboard — RC STORE')
  const [session, setSession] = useState<Session | null>(null)
  const [authLoading, setAuthLoading] = useState(Boolean(supabase))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [remembered] = useState(() => readJson<{ tab?: AdminTab; editor?: PendingEditor }>(UI_KEY))
  const pendingEditor = useRef<PendingEditor>(remembered?.editor ?? null)
  const hasLoaded = useRef(false)
  const [tab, setTab] = useState<AdminTab>(remembered?.tab && ['products', 'categories', 'banners', 'settings', 'enquiries'].includes(remembered.tab) ? remembered.tab : 'products')
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [categoriesMissing, setCategoriesMissing] = useState(false)
  const [banners, setBanners] = useState<Banner[]>([])
  const [enquiries, setEnquiries] = useState<Enquiry[]>([])
  const [loadingData, setLoadingData] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [template, setTemplate] = useState<Product | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editorKey, setEditorKey] = useState(0)
  const [query, setQuery] = useState('')
  const [lowOnly, setLowOnly] = useState(false)

  useEffect(() => {
    if (!supabase) { setAuthLoading(false); return }
    const client = supabase
    client.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError(sessionError.message)
      const current = data.session
      if (current && current.user.app_metadata.role === 'admin') setSession((previous) => keepSession(previous, current))
      else if (current) { void client.auth.signOut(); setError('This account does not have administrator access.') }
      setAuthLoading(false)
    })
    const { data: listener } = client.auth.onAuthStateChange((_event, current) => {
      if (current?.user.app_metadata.role === 'admin') setSession((previous) => keepSession(previous, current))
      else setSession(null)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  useEffect(() => {
    if (!userId || !supabase) { hasLoaded.current = false; return }
    let cancelled = false
    if (!hasLoaded.current) setLoadingData(true)
    Promise.all([
      supabase.from('products').select('*').order('created_at', { ascending: false }),
      supabase.from('categories').select('*').order('sort_order').order('name'),
      supabase.from('banners').select('*').order('created_at', { ascending: false }),
      supabase.from('enquiries').select('*').order('created_at', { ascending: false }),
    ]).then(([productResult, categoryResult, bannerResult, enquiryResult]) => {
      if (cancelled) return
      const firstError = productResult.error || bannerResult.error || enquiryResult.error
      if (firstError) setError(errMsg(firstError, 'Could not load your store data.'))
      else {
        setProducts(productResult.data as Product[])
        setBanners(bannerResult.data as Banner[])
        setEnquiries(enquiryResult.data as Enquiry[])
      }
      if (categoryResult.error) { setCategoriesMissing(true); setCategories([]) }
      else { setCategoriesMissing(false); setCategories(categoryResult.data as Category[]) }
      // Reopen the form the owner was in if the browser unloaded the page (for example while using the camera).
      const pending = pendingEditor.current
      pendingEditor.current = null
      if (pending && !productResult.error) {
        const list = productResult.data as Product[]
        if (pending.mode === 'new') openEditor({})
        else {
          const found = list.find((item) => item.id === pending.id)
          if (found) openEditor(pending.mode === 'edit' ? { editing: found } : { template: found })
        }
      }
    }).finally(() => { if (!cancelled) { hasLoaded.current = true; setLoadingData(false) } })
    return () => { cancelled = true }
  }, [userId])

  useEffect(() => {
    const editor: PendingEditor = formOpen ? (editing ? { mode: 'edit', id: editing.id } : template ? { mode: 'copy', id: template.id } : { mode: 'new' }) : null
    writeJson(UI_KEY, { tab, editor })
  }, [tab, formOpen, editing, template])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3500)
    return () => window.clearTimeout(timer)
  }, [notice])

  const categoryNames = useMemo(() => {
    const base = categories.length ? categories.map((item) => item.name) : defaultCategories
    return Array.from(new Set([...base, ...products.map((item) => item.category).filter(Boolean)]))
  }, [categories, products])

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return products.filter((item) => (!lowOnly || item.stock <= LOW_STOCK) && `${item.name} ${item.category}`.toLowerCase().includes(needle))
  }, [products, query, lowOnly])

  async function signIn(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setError('')
    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (signInError) { setError(signInError.message); return }
    if (data.user.app_metadata.role !== 'admin') {
      await supabase.auth.signOut()
      setError('This account does not have administrator access.')
    }
  }

  async function signOut() {
    if (!supabase) return
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError(signOutError.message)
    else { setSession(null); removeKey(UI_KEY); pendingEditor.current = null; setFormOpen(false) }
  }

  async function patchProduct(item: Product, patch: Partial<ProductInput>, message?: string) {
    setError('')
    setProducts((current) => current.map((entry) => (entry.id === item.id ? { ...entry, ...patch } : entry)))
    try {
      await updateProductFields(item.id, patch)
      if (message) setNotice(message)
    } catch (caught) {
      setProducts((current) => current.map((entry) => (entry.id === item.id ? item : entry)))
      setError(errMsg(caught, 'Could not update that piece. Check your internet and try again.'))
    }
  }

  async function removeProduct(item: Product) {
    if (!window.confirm(`Delete "${item.name}" for good?\n\nThis cannot be undone. If you might sell it again, use Hide instead.`)) return
    try {
      await deleteProduct(item.id)
      setProducts((current) => current.filter((entry) => entry.id !== item.id))
      setNotice('Piece deleted.')
    } catch (caught) { setError(errMsg(caught, 'Could not delete that piece.')) }
  }

  function openEditor(next: { editing?: Product | null; template?: Product | null }) {
    setEditing(next.editing ?? null)
    setTemplate(next.template ?? null)
    setEditorKey((key) => key + 1)
    setFormOpen(true)
    setTab('products')
  }

  if (!isSupabaseConfigured) return <main className="admin-setup"><div className="admin-login-card"><Logo /><p className="eyebrow">Store management</p><h1>Connect your<br />store backend.</h1><p>Add your Supabase URL and anon key in <code>.env</code>, run the schema in <code>supabase/schema.sql</code>, then sign in with an admin account.</p><Link to="/" className="underlined-link">Back to the store <ArrowRight size={15} /></Link></div></main>
  if (authLoading) return <main className="admin-setup"><p>Checking administrator access…</p></main>
  if (!session) return (
    <main className="admin-setup">
      <form className="admin-login-card" onSubmit={signIn}>
        <Logo /><p className="eyebrow">Private access · RC STORE</p><h1>Good to<br />have you back.</h1><p>Sign in with your authorised store account.</p>
        <label>Email address<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>Password
          <span className="password-field">
            <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
            <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </span>
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-dark" type="submit">Sign in <ArrowRight size={15} /></button>
        <Link to="/" className="underlined-link">Back to the store <ArrowLeft size={14} /></Link>
      </form>
    </main>
  )

  const needAttention = products.filter((item) => item.is_active && item.stock <= LOW_STOCK).length
  const tabCounts: Record<string, number | undefined> = { products: products.length, categories: categoryNames.length, banners: banners.length, enquiries: enquiries.length }

  return (
    <main className="admin-page page-shell">
      <div className="admin-top"><div><p className="eyebrow">RC STORE · PRIVATE</p><h1>Store dashboard</h1></div><button className="text-button" onClick={signOut}>Sign out <ArrowRight size={14} /></button></div>
      <div className="admin-stats">
        <div><span>Pieces in catalogue</span><strong>{products.length}</strong></div>
        <div><span>Live on the website</span><strong>{products.filter((item) => item.is_active).length}</strong></div>
        <div><span>Low or sold out</span><strong>{needAttention}</strong></div>
      </div>
      <div className="admin-tabs">{(['products', 'categories', 'banners', 'enquiries', 'settings'] as const).map((item) => <button key={item} className={tab === item ? 'active' : ''} onClick={() => { setTab(item); setError(''); setNotice('') }}>{item === 'settings' ? 'Store settings' : item}{tabCounts[item] !== undefined && <span>{tabCounts[item]}</span>}</button>)}</div>
      {error && <p className="admin-alert" role="alert">{error}</p>}{notice && <p className="admin-notice" role="status">{notice}</p>}
      {loadingData ? <p className="admin-loading">Loading your store data…</p> : tab === 'products' ? (
        <section className="admin-table-section">
          <div className="admin-section-heading"><div><p className="eyebrow">Your inventory</p><h2>Products</h2></div><button className="button button-dark" onClick={() => openEditor({})}><Plus size={15} /> Add product</button></div>
          {formOpen && (
            <ProductEditor
              key={editorKey}
              product={editing}
              template={template}
              categoryNames={categoryNames}
              onClose={() => setFormOpen(false)}
              onSaved={(item) => {
                setProducts((current) => editing ? current.map((entry) => entry.id === item.id ? item : entry) : [item, ...current])
                setFormOpen(false)
                setNotice(editing ? 'Changes saved.' : 'New piece added to your store.')
              }}
              onError={setError}
            />
          )}
          <div className="admin-toolbar">
            <label className="admin-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search your pieces" aria-label="Search your pieces" />{query && <button type="button" className="icon-button" onClick={() => setQuery('')} aria-label="Clear search"><X size={15} /></button>}</label>
            <button type="button" className={`chip-toggle ${lowOnly ? 'on' : ''}`} onClick={() => setLowOnly(!lowOnly)}>Low / sold out only</button>
          </div>
          <ul className="prod-list">
            {shown.map((item) => (
              <li key={item.id} className={`prod-row ${item.is_active ? '' : 'is-hidden'}`}>
                <img className="prod-thumb" src={item.images[0] || editorialImages.hero} alt="" loading="lazy" />
                <div className="prod-info">
                  <strong>{item.name}</strong>
                  <span>{item.category} · {money(item.price)}</span>
                  <div className="badges">
                    <span className={`badge ${item.is_active ? '' : 'badge-off'}`}>{item.is_active ? 'Live' : 'Hidden'}</span>
                    {item.stock === 0 ? <span className="badge badge-out">Sold out</span> : item.stock <= LOW_STOCK ? <span className="badge badge-warn">Low stock</span> : null}
                    {item.is_new && <span className="badge badge-gold">New</span>}
                    {item.is_featured && <span className="badge badge-gold">Featured</span>}
                  </div>
                </div>
                <div className="prod-stock">
                  <span>In stock</span>
                  <StockStepper value={item.stock} onChange={(next) => patchProduct(item, { stock: next }, next === 0 ? `"${item.name}" marked sold out.` : 'Stock updated.')} />
                </div>
                <div className="prod-actions">
                  <button className="icon-action" onClick={() => openEditor({ editing: item })}><Pencil size={14} /> Edit</button>
                  <button className="icon-action" onClick={() => openEditor({ template: item })}><Copy size={14} /> Copy</button>
                  <button className="icon-action" onClick={() => patchProduct(item, { is_active: !item.is_active }, item.is_active ? `"${item.name}" is now hidden from the website.` : `"${item.name}" is live again.`)}>{item.is_active ? <><EyeOff size={14} /> Hide</> : <><Eye size={14} /> Show</>}</button>
                  <button className="icon-action danger" onClick={() => removeProduct(item)}><Trash2 size={14} /> Delete</button>
                </div>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="admin-empty">{products.length === 0 ? 'Your catalogue is ready for its first piece.' : 'No pieces match your search.'}</p>}
        </section>
      ) : tab === 'categories' ? (
        <CategoryManager
          categories={categories}
          missing={categoriesMissing}
          products={products}
          onAdded={(item) => { setCategories((current) => [...current, item]); setNotice('Category added.') }}
          onRenamed={(item, oldName) => {
            setCategories((current) => current.map((entry) => entry.id === item.id ? item : entry))
            setProducts((current) => current.map((entry) => entry.category === oldName ? { ...entry, category: item.name } : entry))
            setNotice('Category renamed.')
          }}
          onRemoved={(id) => { setCategories((current) => current.filter((entry) => entry.id !== id)); setNotice('Category removed.') }}
          onError={setError}
        />
      ) : tab === 'banners' ? (
        <BannerManager
          banners={banners}
          categoryNames={categoryNames}
          onSaved={(banner) => { setBanners((current) => [banner, ...current]); setNotice('Homepage banner added.') }}
          onUpdated={(banner) => setBanners((current) => current.map((item) => item.id === banner.id ? banner : item))}
          onRemoved={(id) => setBanners((current) => current.filter((item) => item.id !== id))}
          onError={setError}
        />
      ) : tab === 'settings' ? (
        <SettingsManager onError={setError} onNotice={setNotice} />
      ) : (
        <section className="admin-table-section"><div className="admin-section-heading"><div><p className="eyebrow">From your customers</p><h2>Enquiries</h2></div></div>
          <div className="enquiry-list">{enquiries.map((item) => <article key={item.id}><div><strong>{item.name}</strong><a href={`tel:${item.phone}`}>{item.phone}</a><a className="icon-action" href={`https://wa.me/${whatsappDigits(item.phone)}`} target="_blank" rel="noreferrer"><MessageCircle size={14} /> Reply on WhatsApp</a></div><p>{item.message}</p><time>{new Date(item.created_at).toLocaleDateString('en-PK')}</time></article>)}{enquiries.length === 0 && <p className="admin-empty">No customer enquiries yet.</p>}</div>
        </section>
      )}
      <p className="admin-footnote"><ShieldCheck size={14} /> Private dashboard · access is controlled by Supabase admin role.</p>
    </main>
  )
}

function ProductEditor({ product, template, categoryNames, onClose, onSaved, onError }: {
  product: Product | null
  template: Product | null
  categoryNames: string[]
  onClose: () => void
  onSaved: (product: Product) => void
  onError: (message: string) => void
}) {
  const formRef = useRef<HTMLFormElement>(null)
  const draftKey = `rc-draft:${product ? `edit-${product.id}` : template ? `copy-${template.id}` : 'new'}`
  const [base] = useState(() => baseFields(product, template, categoryNames))
  const [restored, setRestored] = useState(() => readJson<{ fields: Fields }>(draftKey)?.fields ?? null)
  const start = restored ?? base
  const [name, setName] = useState(start.name)
  const [category, setCategory] = useState(start.category)
  const [description, setDescription] = useState(start.description)
  const [price, setPrice] = useState(start.price)
  const [compareAt, setCompareAt] = useState(start.compareAt)
  const [sizes, setSizes] = useState(start.sizes)
  const [colors, setColors] = useState(start.colors)
  const [stock, setStock] = useState(start.stock)
  const [active, setActive] = useState(start.active)
  const [isNew, setIsNew] = useState(start.isNew)
  const [featured, setFeatured] = useState(start.featured)
  const [images, setImages] = useState<string[]>(start.images)
  const [progress, setProgress] = useState('')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  // Save a draft as the owner types, so switching apps, a phone call or the camera never loses the form.
  const snapshot = JSON.stringify({ name, category, description, price, compareAt, sizes, colors, stock, active, isNew, featured, images })
  const dirty = snapshot !== JSON.stringify(base)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (dirty) writeJson(draftKey, { fields: JSON.parse(snapshot) })
      else removeKey(draftKey)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [snapshot, dirty, draftKey])

  function startOver() {
    removeKey(draftKey)
    setName(base.name); setCategory(base.category); setDescription(base.description); setPrice(base.price); setCompareAt(base.compareAt)
    setSizes(base.sizes); setColors(base.colors); setStock(base.stock); setActive(base.active); setIsNew(base.isNew)
    setFeatured(base.featured); setImages(base.images); setRestored(null)
  }

  function requestClose() {
    if (dirty && !window.confirm('Close without saving? Your changes on this form will be lost.')) return
    removeKey(draftKey)
    onClose()
  }

  // On a phone the editor can open far above the thumb: bring it into view.
  useEffect(() => { formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, [])

  const categoryOptions = !category || categoryNames.includes(category) ? categoryNames : [category, ...categoryNames]

  async function addImages(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!files.length) return
    const room = MAX_PHOTOS - images.length
    if (room <= 0) { onError(`You can add up to ${MAX_PHOTOS} photos per piece.`); return }
    const batch = files.slice(0, room)
    if (files.length > room) onError(`Only the first ${room} photos were added — the limit is ${MAX_PHOTOS} per piece.`)
    setUploading(true)
    try {
      for (let index = 0; index < batch.length; index += 1) {
        setProgress(`Uploading photo ${index + 1} of ${batch.length}…`)
        const url = await uploadProductImage(batch[index])
        setImages((current) => [...current, url])
      }
    } catch (caught) { onError(errMsg(caught, 'Photo upload failed. Please try again.')) }
    finally { setUploading(false); setProgress('') }
  }

  function makeCover(index: number) {
    setImages((current) => [current[index], ...current.filter((_, position) => position !== index)])
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!images.length) { onError('Add at least one product photo.'); return }
    const cleanName = name.trim()
    const slug = product?.slug || baseSlug(cleanName) || `piece-${randomBit()}`
    const payload: ProductInput = {
      name: cleanName,
      slug,
      category: category.trim(),
      description: description.trim(),
      price: Number(price),
      compare_at_price: compareAt ? Number(compareAt) : null,
      sizes: sizes.split(',').map((item) => item.trim()).filter(Boolean),
      colors: colors.split(',').map((item) => item.trim()).filter(Boolean),
      stock: Number(stock),
      is_active: active,
      is_new: isNew,
      is_featured: featured,
      images,
    }
    if (!payload.name || !payload.category || !Number.isFinite(payload.price) || payload.price < 0 || !Number.isInteger(payload.stock) || payload.stock < 0 || (payload.compare_at_price !== null && payload.compare_at_price < payload.price)) {
      onError('Check the name, category, price, original price (must be higher than the price) and stock.')
      return
    }
    setSaving(true)
    try {
      let saved: Product
      try { saved = await saveProduct(payload, product?.id) }
      catch (caught) {
        if (!product && isUniqueViolation(caught)) saved = await saveProduct({ ...payload, slug: `${slug}-${randomBit()}` })
        else throw caught
      }
      removeKey(draftKey)
      onSaved(saved)
    } catch (caught) { onError(errMsg(caught, 'Could not save this piece.')) }
    finally { setSaving(false) }
  }

  return (
    <form className="product-editor" onSubmit={submit} ref={formRef}>
      <div className="editor-head"><h3>{product ? 'Edit piece' : template ? 'Copy of a piece' : 'Add a piece'}</h3><button type="button" className="icon-button" onClick={requestClose} aria-label="Close editor"><X size={20} /></button></div>
      {restored && <p className="draft-note">We kept your unsaved changes. <button type="button" onClick={startOver}>Start over</button></p>}
      <div className="editor-fields">
        <label>Product name<input required value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Category
          <select required value={category} onChange={(event) => setCategory(event.target.value)}>
            {categoryOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="wide-field">Description<textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <label>Price (Rs)<input type="number" inputMode="numeric" min="0" step="1" required value={price} onChange={(event) => setPrice(event.target.value)} /></label>
        <label>Original price (optional)<input type="number" inputMode="numeric" min="0" step="1" value={compareAt} onChange={(event) => setCompareAt(event.target.value)} placeholder="Fill in to show a discount" /></label>
        <label>Sizes (comma separated)<input value={sizes} onChange={(event) => setSizes(event.target.value)} placeholder="S, M, L, XL" /></label>
        <label>Colours (comma separated)<input value={colors} onChange={(event) => setColors(event.target.value)} placeholder="Black, Olive" /></label>
        <label>Stock quantity<input type="number" inputMode="numeric" min="0" step="1" required value={stock} onChange={(event) => setStock(event.target.value)} /></label>
        <div className="wide-field photo-field">
          <span className="field-title">Photos · the first one is the cover ({images.length}/{MAX_PHOTOS})</span>
          <label className="button button-dark add-photo"><Camera size={16} /> {uploading ? progress || 'Uploading…' : 'Take or choose photos'}<input type="file" accept="image/*" multiple hidden onChange={addImages} disabled={uploading || images.length >= MAX_PHOTOS} /></label>
          <div className="photo-grid">
            {images.map((image, index) => (
              <div className="photo-tile" key={image}>
                <img src={image} alt={`Product photo ${index + 1}`} />
                {index === 0 && <span className="cover-tag">Cover</span>}
                <div className="tile-actions">
                  {index > 0 && <button type="button" onClick={() => makeCover(index)}>Make cover</button>}
                  <button type="button" onClick={() => setImages((current) => current.filter((_, position) => position !== index))}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        </div>
        <label className="checkbox-field"><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /> Visible on the website</label>
        <label className="checkbox-field"><input type="checkbox" checked={isNew} onChange={(event) => setIsNew(event.target.checked)} /> Show in "New arrivals"</label>
        <label className="checkbox-field"><input type="checkbox" checked={featured} onChange={(event) => setFeatured(event.target.checked)} /> Featured (listed first)</label>
      </div>
      <div className="editor-actions"><button type="button" className="text-button" onClick={requestClose}>Cancel</button><button className="button button-dark" type="submit" disabled={saving || uploading}>{saving ? 'Saving…' : 'Save piece'} <Check size={15} /></button></div>
    </form>
  )
}

function CategoryManager({ categories, missing, products, onAdded, onRenamed, onRemoved, onError }: {
  categories: Category[]
  missing: boolean
  products: Product[]
  onAdded: (category: Category) => void
  onRenamed: (category: Category, oldName: string) => void
  onRemoved: (id: string) => void
  onError: (message: string) => void
}) {
  const [name, setName] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const countFor = (categoryName: string) => products.filter((item) => item.category === categoryName).length

  async function add(event: FormEvent) {
    event.preventDefault()
    const clean = name.trim()
    if (!clean) return
    if (categories.some((item) => item.name.toLowerCase() === clean.toLowerCase())) { onError('That category already exists.'); return }
    setBusy(true)
    try {
      onAdded(await addCategory(clean, categories.reduce((max, item) => Math.max(max, item.sort_order), 0) + 1))
      setName('')
    } catch (caught) { onError(errMsg(caught, 'Could not add the category.')) }
    finally { setBusy(false) }
  }

  async function rename(item: Category) {
    const clean = draft.trim()
    if (!clean || clean === item.name) { setEditId(null); return }
    if (categories.some((other) => other.id !== item.id && other.name.toLowerCase() === clean.toLowerCase())) { onError('Another category already uses that name.'); return }
    setBusy(true)
    try {
      onRenamed(await renameCategory(item.id, item.name, clean), item.name)
      setEditId(null)
    } catch (caught) { onError(errMsg(caught, 'Could not rename the category.')) }
    finally { setBusy(false) }
  }

  async function remove(item: Category) {
    const used = countFor(item.name)
    if (used > 0) { onError(`"${item.name}" still has ${used} ${used === 1 ? 'piece' : 'pieces'}. Move them to another category first.`); return }
    if (!window.confirm(`Remove the category "${item.name}"?`)) return
    try { await deleteCategory(item.id); onRemoved(item.id) }
    catch (caught) { onError(errMsg(caught, 'Could not remove the category.')) }
  }

  return (
    <section className="admin-table-section">
      <div className="admin-section-heading"><div><p className="eyebrow">Shelves of your store</p><h2>Categories</h2></div></div>
      {missing ? <p className="admin-alert">Category management needs one small database update. Open the Supabase SQL Editor and run the latest <code>supabase/schema.sql</code>, then refresh this page.</p> : (
        <>
          <form className="banner-form cat-form" onSubmit={add}>
            <label>New category<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Shalwar Kameez" /></label>
            <button className="button button-dark" disabled={busy}>Add category <Plus size={15} /></button>
          </form>
          <ul className="cat-list">
            {categories.map((item) => (
              <li key={item.id} className="cat-row">
                {editId === item.id ? (
                  <form className="cat-edit" onSubmit={(event) => { event.preventDefault(); void rename(item) }}>
                    <input autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Category name" />
                    <button className="icon-action" disabled={busy}><Check size={14} /> Save</button>
                    <button type="button" className="icon-action" onClick={() => setEditId(null)}>Cancel</button>
                  </form>
                ) : (
                  <>
                    <div><strong>{item.name}</strong><span>{countFor(item.name)} {countFor(item.name) === 1 ? 'piece' : 'pieces'}</span></div>
                    <div className="prod-actions">
                      <button className="icon-action" onClick={() => { setEditId(item.id); setDraft(item.name) }}><Pencil size={14} /> Rename</button>
                      <button className="icon-action danger" onClick={() => remove(item)}><Trash2 size={14} /> Remove</button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
          {categories.length === 0 && <p className="admin-empty">No categories yet — add your first one above.</p>}
        </>
      )}
    </section>
  )
}

function BannerManager({ banners, categoryNames, onSaved, onUpdated, onRemoved, onError }: {
  banners: Banner[]
  categoryNames: string[]
  onSaved: (banner: Banner) => void
  onUpdated: (banner: Banner) => void
  onRemoved: (id: string) => void
  onError: (message: string) => void
}) {
  const [title, setTitle] = useState('')
  const [image, setImage] = useState('')
  const [destination, setDestination] = useState('/collections')
  const [customLink, setCustomLink] = useState('')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploading(true)
    try { setImage(await uploadProductImage(file)) }
    catch (caught) { onError(errMsg(caught, 'Photo upload failed. Please try again.')) }
    finally { setUploading(false) }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    if (!image) { onError('Add a banner photo first.'); return }
    const link = destination === 'custom' ? customLink.trim() : destination
    setSaving(true)
    const { data, error } = await supabase.from('banners').insert({ title: title.trim(), image_url: image, link: link || '/collections', is_active: true }).select().single()
    setSaving(false)
    if (error) { onError(errMsg(error, 'Could not add the banner.')); return }
    onSaved(data as Banner)
    setTitle(''); setImage(''); setDestination('/collections'); setCustomLink('')
  }

  async function toggle(banner: Banner) {
    if (!supabase) return
    const { data, error } = await supabase.from('banners').update({ is_active: !banner.is_active }).eq('id', banner.id).select().single()
    if (error) { onError(errMsg(error, 'Could not update the banner.')); return }
    onUpdated(data as Banner)
  }

  async function remove(banner: Banner) {
    if (!supabase || !window.confirm(`Remove "${banner.title}" from homepage banners?`)) return
    const { error } = await supabase.from('banners').delete().eq('id', banner.id)
    if (error) { onError(errMsg(error, 'Could not remove the banner.')); return }
    onRemoved(banner.id)
  }

  return (
    <section className="admin-table-section">
      <div className="admin-section-heading"><div><p className="eyebrow">Homepage storytelling</p><h2>Homepage banners</h2></div></div>
      <p className="admin-hint">The homepage shows your newest <strong>live</strong> banner. Add a sale or season photo here and hide the old one.</p>
      <form className="banner-form" onSubmit={submit}>
        <label>Banner title<input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Winter Sale — up to 30% off" /></label>
        <div className="banner-photo">
          <span className="field-title">Banner photo</span>
          <label className="button button-dark add-photo"><Camera size={16} /> {uploading ? 'Uploading…' : image ? 'Change photo' : 'Choose photo'}<input type="file" accept="image/*" hidden onChange={upload} disabled={uploading} /></label>
          {image && <img className="banner-preview" src={image} alt="Banner preview" />}
        </div>
        <label>Where should it lead?
          <select value={destination} onChange={(event) => setDestination(event.target.value)}>
            <option value="/collections">All pieces</option>
            {categoryNames.map((item) => <option key={item} value={`/collections?category=${encodeURIComponent(item)}`}>{item}</option>)}
            <option value="custom">Another link…</option>
          </select>
        </label>
        {destination === 'custom' && <label>Link<input required value={customLink} onChange={(event) => setCustomLink(event.target.value)} placeholder="https://…" /></label>}
        <button className="button button-dark" disabled={saving || uploading}>{saving ? 'Adding…' : 'Add banner'} <Plus size={15} /></button>
      </form>
      <div className="banner-admin-grid">{banners.map((banner) => <article key={banner.id}><img src={banner.image_url} alt={banner.title} /><div><strong>{banner.title}</strong><span>{banner.link}</span><small>{banner.is_active ? 'Live' : 'Hidden'}</small><div className="banner-actions"><button className="icon-action" onClick={() => toggle(banner)}>{banner.is_active ? 'Hide' : 'Publish'}</button><button className="icon-action danger" onClick={() => remove(banner)}>Remove</button></div></div></article>)}{banners.length === 0 && <p className="admin-empty">Add a banner to prepare your next homepage feature.</p>}</div>
    </section>
  )
}

const cleanHandle = (value: string) =>
  value.trim().replace(/^(https?:\/\/)?(www\.|m\.)?tiktok\.com\//i, '').replace(/[?#/].*$/, '').replace(/^@/, '').replace(/\s+/g, '')

function SettingsManager({ onError, onNotice }: { onError: (message: string) => void; onNotice: (message: string) => void }) {
  const { settings, status, save } = useSettings()
  const [form, setForm] = useState<StoreSettings>(settings)
  const [saving, setSaving] = useState(false)
  const set = (key: keyof StoreSettings) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const changed = JSON.stringify(form) !== JSON.stringify(settings)
  const orderDigits = whatsappDigits(form.whatsapp_number)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (orderDigits.length < 11 || orderDigits.length > 15) { onError('Enter a full WhatsApp number, for example 0300 1234567.'); return }
    const handle = cleanHandle(form.tiktok_handle)
    if (!handle) { onError('Enter your TikTok username, for example rc.store68.'); return }
    if (form.maps_link.trim() && !/^https?:\/\//i.test(form.maps_link.trim())) { onError('The directions link must start with https://'); return }
    const next: StoreSettings = {
      whatsapp_number: orderDigits,
      phone: form.phone.trim(),
      address: form.address.trim(),
      maps_link: form.maps_link.trim(),
      opening_hours: form.opening_hours.trim(),
      tiktok_handle: handle,
      hero_title: form.hero_title.trim(),
      hero_subtitle: form.hero_subtitle.trim(),
      announcement: form.announcement.trim(),
    }
    setSaving(true)
    try {
      await save(next)
      setForm(next)
      onNotice('Settings saved. Your website is updated.')
    } catch (caught) { onError(errMsg(caught, 'Could not save your settings. Check your internet and try again.')) }
    finally { setSaving(false) }
  }

  return (
    <section className="admin-table-section">
      <div className="admin-section-heading"><div><p className="eyebrow">Your details on the website</p><h2>Store settings</h2></div></div>
      {status === 'missing' && <p className="admin-alert">Settings need one small database update. Open the Supabase SQL Editor and run the latest <code>supabase/schema.sql</code>, then refresh this page.</p>}
      <form className="product-editor settings-form" onSubmit={submit}>
        <div className="settings-group">
          <h3>Orders &amp; contact</h3>
          <div className="editor-fields">
            <label>WhatsApp number for orders
              <input type="tel" inputMode="tel" required value={form.whatsapp_number} onChange={set('whatsapp_number')} placeholder="0300 1234567" />
              <span className="field-hint">Every "Order on WhatsApp" button sends the customer here.{orderDigits.length >= 11 && <> <a href={`https://wa.me/${orderDigits}`} target="_blank" rel="noreferrer">Test this number</a></>}</span>
            </label>
            <label>Shop phone (optional)
              <input type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} placeholder="For customers who prefer to call" />
              <span className="field-hint">Shown on the website with a tap-to-call link.</span>
            </label>
          </div>
        </div>
        <div className="settings-group">
          <h3>Find the shop</h3>
          <div className="editor-fields">
            <label>Shop address<textarea rows={3} required value={form.address} onChange={set('address')} placeholder={'Shop name, bazaar or road\nHaroonabad, Punjab'} /><span className="field-hint">Each new line starts a new line on the website.</span></label>
            <label>Opening hours (optional)<textarea rows={3} value={form.opening_hours} onChange={set('opening_hours')} placeholder={'Mon – Sat: 10am – 9pm\nFriday: 3pm – 9pm'} /></label>
            <label className="wide-field">"Get directions" link (optional)<input type="url" inputMode="url" value={form.maps_link} onChange={set('maps_link')} placeholder="Paste your Google Maps share link" /><span className="field-hint">In Google Maps open your shop, tap Share and copy the link. Leave empty to search by your address instead.</span></label>
          </div>
        </div>
        <div className="settings-group">
          <h3>Social</h3>
          <div className="editor-fields">
            <label>TikTok username<input required value={form.tiktok_handle} onChange={set('tiktok_handle')} placeholder="rc.store68" /><span className="field-hint">Without the @. Pasting your TikTok link also works.</span></label>
          </div>
        </div>
        <div className="settings-group">
          <h3>Homepage words</h3>
          <div className="editor-fields">
            <label>Big headline<textarea rows={2} required value={form.hero_title} onChange={set('hero_title')} maxLength={80} /><span className="field-hint">Shown in capitals. A new line makes a line break.</span></label>
            <label>Line under the headline<textarea rows={2} required value={form.hero_subtitle} onChange={set('hero_subtitle')} maxLength={160} /></label>
            <label className="wide-field">Announcement bar (optional)<input value={form.announcement} onChange={set('announcement')} maxLength={160} placeholder="e.g. Eid sale — 20% off all jackets until Friday" /><span className="field-hint">A thin bar across the top of every page. Clear the box to remove it.</span></label>
          </div>
        </div>
        <div className="editor-actions"><button className="button button-dark" type="submit" disabled={saving || !changed}>{saving ? 'Saving…' : changed ? 'Save settings' : 'All saved'} <Check size={15} /></button></div>
      </form>
    </section>
  )
}

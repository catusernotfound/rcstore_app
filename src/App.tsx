import { Fragment, Suspense, lazy, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, Menu,
  MessageCircle, Minus, Plus, Search, SlidersHorizontal, X,
} from 'lucide-react'
import { defaultCategories, demoProducts, editorialImages } from './data'
import { fetchBanners, fetchCategories, fetchProducts, isSupabaseConfigured, submitEnquiry } from './publicApi'
import type { Banner, Product } from './types'
import { Lines, Logo, money, pickNewArrivals } from './shared'
import { SettingsProvider, mapsUrl, tiktokUrl, useSettings } from './settings'
import { useHeaderScroll, useScrollReveal } from './motion'
import { usePageMeta, useStoreSchema } from './meta'

const TICKER_ITEMS = ['GOOD STYLE, NO OCCASION NEEDED', 'CONSIDERED LAYERS · EVERYDAY ESSENTIALS', 'HAROONABAD, PAKISTAN']

const Admin = lazy(() => import('./Admin'))


function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const navigate = useNavigate()

  function searchProducts(event: FormEvent) {
    event.preventDefault()
    navigate(`/collections${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`)
    setSearchOpen(false)
    setMenuOpen(false)
  }

  return (
    <header className="site-header">
      <div className="header-inner">
        <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <Logo />
        <nav className={`main-nav ${menuOpen ? 'nav-open' : ''}`} aria-label="Main navigation">
          <Link to="/collections" onClick={() => setMenuOpen(false)}>Shop all</Link>
          <Link to="/#new-arrivals" onClick={() => setMenuOpen(false)}>New arrivals</Link>
          <Link to="/#collections" onClick={() => setMenuOpen(false)}>Collections</Link>
          <Link to="/#our-store" onClick={() => setMenuOpen(false)}>Our store</Link>
        </nav>
        <div className="header-actions">
          <button className="icon-button" aria-label="Search products" onClick={() => setSearchOpen(!searchOpen)}>
            <Search size={19} />
          </button>
          <Link className="header-shop-link" to="/collections">Discover the collection <ArrowRight size={14} /></Link>
        </div>
      </div>
      {searchOpen && (
        <form className="search-bar" onSubmit={searchProducts}>
          <Search size={18} />
          <input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search the collection..." aria-label="Search products" />
          <button type="submit" className="text-button">Search</button>
          <button type="button" className="icon-button" onClick={() => setSearchOpen(false)} aria-label="Close search"><X size={18} /></button>
        </form>
      )}
    </header>
  )
}

function WhatsAppLink({ product, size, color, quantity = 1, children, className = '', disabled = false }: {
  product: Product
  size?: string
  color?: string
  quantity?: number
  children: ReactNode
  className?: string
  disabled?: boolean
}) {
  const { settings } = useSettings()
  const message = [
    `Assalam-o-alaikum RC STORE, I would like to order: ${product.name}`,
    `Price: ${money(product.price)}`,
    ...(size ? [`Size: ${size}`] : []),
    ...(color ? [`Colour: ${color}`] : []),
    `Quantity: ${quantity}`,
    '',
    `${window.location.origin}/products/${product.slug}`,
  ].join('\n')
  const href = `https://wa.me/${settings.whatsapp_number}?text=${encodeURIComponent(message)}`
  return <a className={className} href={disabled ? undefined : href} aria-disabled={disabled} target="_blank" rel="noreferrer"><MessageCircle size={17} />{children}</a>
}

function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const discount = product.compare_at_price ? Math.round((1 - product.price / product.compare_at_price) * 100) : 0
  return (
    <article className="product-card" data-rv-i={index % 4}>
      <Link to={`/products/${product.slug}`} className="product-image-wrap" aria-label={`View ${product.name}`}>
        <img src={product.images[0]} alt={product.name} loading="lazy" decoding="async" />
        {product.images[1] && <img className="product-alt-image" src={product.images[1]} alt="" aria-hidden="true" loading="lazy" decoding="async" />}
        {discount > 0 && <span className="sale-badge">−{discount}%</span>}
        {discount === 0 && product.is_new && product.stock > 0 && <span className="new-badge">New</span>}
        {product.stock === 0 && <span className="sold-badge">Sold out</span>}
        <span className="product-quick-view">Discover piece <ArrowUpRight size={15} /></span>
      </Link>
      <div className="product-card-meta"><span>{product.category}</span><span>{product.stock > 0 ? 'In stock' : 'Unavailable'}</span></div>
      <Link to={`/products/${product.slug}`} className="product-name">{product.name}</Link>
      <div className="product-price"><span>{money(product.price)}</span>{product.compare_at_price && <del>{money(product.compare_at_price)}</del>}</div>
    </article>
  )
}

function ProductSkeletons({ count = 4 }: { count?: number }) {
  return (
    <div className="product-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="product-card skeleton" data-rv-i={index}>
          <div className="product-image-wrap" /><div className="sk-line" /><div className="sk-line short" />
        </div>
      ))}
    </div>
  )
}

function ProductPageSkeleton() {
  return (
    <main className="product-detail-page page-shell" aria-busy="true">
      <div className="product-detail">
        <div className="product-gallery"><div className="product-main-image sk-block" /></div>
        <div className="product-detail-copy"><div className="sk-line short" /><div className="sk-line tall" /><div className="sk-line" /><div className="sk-line" /><div className="sk-line short" /></div>
      </div>
    </main>
  )
}

function SectionHeading({ eyebrow, title, action, to = '/collections' }: { eyebrow: string; title: string; action?: string; to?: string }) {
  return (
    <div className="section-heading">
      <div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>
      {action && <Link className="underlined-link" to={to}>{action}<ArrowRight size={15} /></Link>}
    </div>
  )
}

function Home({ products, banners, loading }: { products: Product[]; banners: Banner[]; loading: boolean }) {
  const { settings } = useSettings()
  usePageMeta('RC STORE — Elevated Everyday Style')
  const tiktok = tiktokUrl(settings.tiktok_handle)
  const arrivals = pickNewArrivals(products).slice(0, 4)
  // Real pieces from the shop when they exist; stock editorial photos only as a fallback.
  const stockImages = [editorialImages.jackets, editorialImages.winter, editorialImages.knitwear, editorialImages.accessories]
  const shopImages = products.map((item) => item.images[0]).filter(Boolean).slice(0, 4)
  const tiktokImages = isSupabaseConfigured ? [...shopImages, ...stockImages].slice(0, 4) : stockImages
  const featuredBanner = banners.find((banner) => banner.is_active)
  const bannerLink = featuredBanner?.link || '/collections?category=Winter%20Clothing'
  return (
    <main>
      <section className="hero">
        <img className="hero-image" src={editorialImages.hero} alt="Men's style editorial in a garden setting" />
        <div className="hero-scrim" />
        <div className="hero-content">
          <p className="hero-kicker"><span /> THE RC STORE EDIT · HAROONABAD</p>
          <p className="hero-mark">RC <span>STORE</span></p>
          <h1><Lines text={settings.hero_title.toUpperCase()} /></h1>
          <p className="hero-copy">{settings.hero_subtitle}</p>
          <div className="hero-buttons">
            <Link to="/collections" className="button button-gold">Shop collection <ArrowRight size={16} /></Link>
            <a href="#new-arrivals" className="button button-outline-light">Explore new arrivals <ArrowDown size={15} /></a>
          </div>
        </div>
        <div className="hero-side-note">A considered wardrobe. Made for every day.</div>
      </section>

      <div className="ticker" role="marquee" aria-label="RC STORE — good style, no occasion needed"><div className="ticker-track">{[0, 1].map((copy) => <div className="ticker-group" key={copy} aria-hidden={copy === 1}>{[...TICKER_ITEMS, ...TICKER_ITEMS].map((text, position) => <Fragment key={position}><span>{text}</span><i>✳</i></Fragment>)}</div>)}</div></div>

      <section className="section section-arrivals" id="new-arrivals">
        <div className="page-shell">
          <SectionHeading eyebrow="Just landed · 01" title="New arrivals" action="View all pieces" />
          {arrivals.length ? (
            <div className="product-grid">
              {arrivals.map((product, index) => <ProductCard key={product.id} product={product} index={index} />)}
            </div>
          ) : loading ? <ProductSkeletons /> : <p className="empty-note">New pieces are on their way. Message us on WhatsApp or follow us on TikTok to see what just landed.</p>}
          {!isSupabaseConfigured && <p className="preview-note">A first look at the collection. Product imagery shown is editorial placeholder photography.</p>}
        </div>
      </section>

      <section className="collection-editorial page-shell" id="collections">
        <div className="editorial-intro">
          <p className="eyebrow">The wardrobe edit · 02</p>
          <h2>Pieces that<br /><em>feel like you.</em></h2>
          <p>Thoughtful layers, familiar favourites, and the details that make an outfit yours. Find your next everyday essential.</p>
          <Link className="underlined-link" to="/collections">Explore all collections <ArrowRight size={15} /></Link>
          <span className="editorial-sidenote">A little more you, every day.</span>
        </div>
        <Link className="editorial-tile tile-winter" to="/collections?category=Winter%20Clothing">
          <img src={editorialImages.winter} alt="Winter-ready menswear editorial" loading="lazy" />
          <span className="tile-number">01 / LAYERS</span><div><span>Ready for colder days</span><h3>Winter<br />collection</h3></div><ArrowUpRight className="tile-arrow" />
        </Link>
        <Link className="editorial-tile tile-jackets" to="/collections?category=Jackets%20%26%20Outerwear">
          <img src={editorialImages.jackets} alt="Modern men's outerwear editorial" loading="lazy" />
          <span className="tile-number">02 / OUTERWEAR</span><div><span>Make the first layer count</span><h3>Jackets &<br />outerwear</h3></div><ArrowUpRight className="tile-arrow" />
        </Link>
        <Link className="editorial-tile tile-knit" to="/collections?category=Sweaters%20%26%20Knitwear">
          <img src={editorialImages.knitwear} alt="Soft men's knitwear editorial" loading="lazy" />
          <span className="tile-number">03 / SOFT GOODS</span><div><span>Comfort with a point of view</span><h3>Sweaters &<br />knitwear</h3></div><ArrowUpRight className="tile-arrow" />
        </Link>
        <Link className="editorial-tile tile-bags" to="/collections?category=Bags%20%26%20Accessories">
          <img src={editorialImages.accessories} alt="Everyday men's accessories" loading="lazy" />
          <span className="tile-number">04 / THE FINISHING TOUCH</span><div><span>Carry what matters</span><h3>Bags &<br />accessories</h3></div><ArrowUpRight className="tile-arrow" />
        </Link>
      </section>

      <section className="winter-banner">
        <img src={featuredBanner?.image_url || editorialImages.winter} alt={featuredBanner?.title || 'A new season calls for a new layer'} loading="lazy" />
        <div className="winter-banner-shade" />
        <div className="winter-banner-content"><p className="eyebrow">The season, considered · 03</p><h2>{featuredBanner?.title || <>A better layer<br />changes everything.</>}</h2><p>Meet the pieces made for chilly mornings and everywhere after.</p>{/^https?:\/\//i.test(bannerLink) ? <a className="button button-light" href={bannerLink} target="_blank" rel="noreferrer">Explore the edit <ArrowRight size={16} /></a> : <Link className="button button-light" to={bannerLink}>Explore the edit <ArrowRight size={16} /></Link>}</div>
        <span className="banner-caption">THE WINTER EDIT — SEASONAL ESSENTIALS</span>
      </section>

      <section className="section social-section">
        <div className="page-shell">
          <SectionHeading eyebrow="A little behind the scenes · 04" title="The RC point of view." />
          <div className="social-intro"><p>Style previews from the RC wardrobe. Visit TikTok for our original videos and the latest looks.</p><a className="social-handle" href={tiktok} target="_blank" rel="noreferrer"><span className="tiktok-glyph">♪</span> @{settings.tiktok_handle} <ArrowUpRight size={15} /></a></div>
          <div className="social-grid">
            {tiktokImages.map((image, index) => (
              <a key={image} className="social-tile" href={tiktok} target="_blank" rel="noreferrer" aria-label={`Explore RC STORE on TikTok · look ${index + 1}`}>
                <img src={image} alt={`RC STORE look ${index + 1}`} loading="lazy" />
                <span className="social-play">♪</span><span className="social-tile-label">FROM THE STORE · @{settings.tiktok_handle.toUpperCase()} <ArrowUpRight size={13} /></span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="visit-section" id="our-store">
        <div className="visit-image"><img src={editorialImages.store} alt="A warm, curated fashion store interior" loading="lazy" /><span>COME ON IN · HAROONABAD</span></div>
        <div className="visit-copy"><p className="eyebrow">Good things are better in person · 05</p><h2>See you<br /><em>at the store.</em></h2><p>Find your fit, feel the fabrics, and meet the people behind RC. We'd love to see you.</p><div className="visit-address"><span>FIND US</span><strong><Lines text={settings.address} /></strong></div>{settings.opening_hours && <div className="visit-address"><span>OPEN</span><strong><Lines text={settings.opening_hours} /></strong></div>}{settings.phone && <div className="visit-address"><span>CALL</span><strong><a href={`tel:${settings.phone.replace(/[^\d+]/g, '')}`}>{settings.phone}</a></strong></div>}<a className="button button-dark" href={mapsUrl(settings)} target="_blank" rel="noreferrer">Get directions <ArrowUpRight size={15} /></a><span className="visit-stamp">RC<br /><small>STORE</small></span></div>
      </section>

      <section className="newsletter-section page-shell">
        <div><p className="eyebrow">A note from RC</p><h2>Good things,<br /><em>straight to your feed.</em></h2></div>
        <div className="newsletter-right"><p>New arrivals, store updates, and the occasional outfit idea. Find us where the good stuff happens.</p><a className="button button-dark" href={tiktok} target="_blank" rel="noreferrer"><span className="tiktok-glyph">♪</span> Follow @{settings.tiktok_handle} <ArrowUpRight size={15} /></a></div>
      </section>
    </main>
  )
}

function Collections({ products, categoryNames, loading }: { products: Product[]; categoryNames: string[]; loading: boolean }) {
  const [params, setParams] = useSearchParams()
  const [selectedCategory, setSelectedCategory] = useState(params.get('category') || 'All pieces')
  const [search, setSearch] = useState(params.get('search') || '')
  const [sort, setSort] = useState('featured')
  const [mobileFilters, setMobileFilters] = useState(false)

  useEffect(() => {
    setSelectedCategory(params.get('category') || 'All pieces')
    setSearch(params.get('search') || '')
  }, [params])

  usePageMeta(selectedCategory === 'All pieces' ? 'Shop all pieces — RC STORE' : `${selectedCategory} — RC STORE`)
  const arrivalIds = useMemo(() => new Set(pickNewArrivals(products).map((item) => item.id)), [products])

  const shown = useMemo(() => {
    let result = products.filter((product) => {
      const categoryMatch = selectedCategory === 'All pieces' || (selectedCategory === 'New arrivals' ? arrivalIds.has(product.id) : product.category === selectedCategory)
      return categoryMatch && `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(search.toLowerCase())
    })
    if (sort === 'featured') result = [...result].sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)))
    if (sort === 'price-low') result = [...result].sort((a, b) => a.price - b.price)
    if (sort === 'price-high') result = [...result].sort((a, b) => b.price - a.price)
    if (sort === 'name') result = [...result].sort((a, b) => a.name.localeCompare(b.name))
    return result
  }, [products, search, selectedCategory, sort, arrivalIds])

  function chooseCategory(category: string) {
    setSelectedCategory(category)
    setParams(category === 'All pieces' ? {} : { category })
  }

  return (
    <main className="catalog-page">
      <div className="catalog-heading page-shell">
        <p className="eyebrow">A wardrobe, well considered · RC STORE</p><h1>Find your<br /><em>everyday favourite.</em></h1>
        <p>Thoughtful layers and familiar favourites, chosen to go with you.</p>
      </div>
      <div className="catalog-toolbar page-shell">
        <button className="filter-mobile" onClick={() => setMobileFilters(!mobileFilters)}><SlidersHorizontal size={16} /> Filter pieces <ChevronDown size={15} /></button>
        <div className={`category-filters ${mobileFilters ? 'filters-open' : ''}`} aria-label="Filter by category">
          {['All pieces', 'New arrivals', ...categoryNames].map((category) => <button key={category} className={selectedCategory === category ? 'active' : ''} onClick={() => chooseCategory(category)}>{category}</button>)}
        </div>
        <form className="catalog-search" onSubmit={(event) => event.preventDefault()}><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a piece" aria-label="Search catalogue" />{search && <button className="icon-button" type="button" onClick={() => setSearch('')} aria-label="Clear search"><X size={14} /></button>}</form>
        <label className="sort-control">Sort by <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort products"><option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="name">Name</option></select></label>
      </div>
      <section className="page-shell catalog-results">
        <div className="results-caption"><span>{shown.length} {shown.length === 1 ? 'piece' : 'pieces'} to explore</span>{!isSupabaseConfigured && <span className="results-note">Sample catalogue · product imagery is placeholder photography</span>}</div>
        {loading && products.length === 0 ? <ProductSkeletons count={8} /> : shown.length ? <div className="product-grid catalog-grid">{shown.map((product, index) => <ProductCard key={product.id} product={product} index={index} />)}</div> : <div className="empty-state"><p className="eyebrow">Nothing here just yet</p><h2>Try another search.</h2><button className="underlined-link" onClick={() => { setSearch(''); chooseCategory('All pieces') }}>Clear filters <ArrowRight size={15} /></button></div>}
      </section>
    </main>
  )
}

function ProductDetail({ products, loading }: { products: Product[]; loading: boolean }) {
  const { slug } = useParams()
  const product = products.find((item) => item.slug === slug)
  const [selectedImage, setSelectedImage] = useState(0)
  const [size, setSize] = useState('')
  const [color, setColor] = useState('')
  const [quantity, setQuantity] = useState(1)
  useEffect(() => {
    setSelectedImage(0)
    setSize('')
    setColor('')
    setQuantity(1)
  }, [slug])
  usePageMeta(
    product ? `${product.name} — RC STORE` : 'RC STORE',
    product ? `${product.name} · ${money(product.price)}. ${product.description}`.slice(0, 158) : undefined,
    product ? {
      '@context': 'https://schema.org', '@type': 'Product', name: product.name, image: product.images, description: product.description,
      offers: { '@type': 'Offer', priceCurrency: 'PKR', price: product.price, availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: typeof window === 'undefined' ? undefined : window.location.href },
    } : null,
  )
  if (!product && loading) return <ProductPageSkeleton />
  if (!product) return <main className="empty-state product-not-found"><p className="eyebrow">Piece not found</p><h1>It may have moved on.</h1><Link className="button button-dark" to="/collections">Explore the collection <ArrowRight size={15} /></Link></main>
  const related = products.filter((item) => item.category === product.category && item.id !== product.id).slice(0, 4)
  const pictures = product.images.length ? product.images : [editorialImages.hero]
  const orderUnavailable = !product.stock || (product.sizes.length > 0 && !size) || (product.colors.length > 0 && !color)
  return (
    <main className="product-detail-page page-shell">
      <Link to="/collections" className="back-link"><ArrowLeft size={15} /> Back to the collection</Link>
      <div className="product-detail">
        <div className="product-gallery">
          <div className="product-main-image"><img key={pictures[selectedImage] || pictures[0]} src={pictures[selectedImage] || pictures[0]} alt={product.name} /></div>
          {pictures.length > 1 && <div className="product-thumbnails">{pictures.map((image, index) => <button key={image + index} className={selectedImage === index ? 'selected' : ''} onClick={() => setSelectedImage(index)} aria-label={`View product image ${index + 1}`}><img src={image} alt="" /></button>)}</div>}
        </div>
        <div className="product-detail-copy">
          <p className="eyebrow">{product.category} · RC STORE</p><h1>{product.name}</h1>
          <div className="product-detail-prices"><span>{money(product.price)}</span>{product.compare_at_price && <del>{money(product.compare_at_price)}</del>}{product.compare_at_price && <span className="detail-discount">{Math.round((1 - product.price / product.compare_at_price) * 100)}% off</span>}</div>
          <div className={`stock-status ${product.stock ? '' : 'stock-out'}`}><span />{product.stock ? `In stock · ${product.stock} available` : 'Currently unavailable'}</div>
          <p className="product-description">{product.description}</p>
          {product.sizes.length > 0 && <fieldset className="option-field"><legend>Choose size <span>{size || 'Select a size'}</span></legend><div className="option-buttons">{product.sizes.map((item) => <button key={item} className={size === item ? 'chosen' : ''} onClick={() => setSize(item)}>{item}</button>)}</div></fieldset>}
          {product.colors.length > 0 && <fieldset className="option-field"><legend>Choose colour <span>{color || 'Select a colour'}</span></legend><div className="option-buttons">{product.colors.map((item) => <button key={item} className={color === item ? 'chosen' : ''} onClick={() => setColor(item)}>{item}</button>)}</div></fieldset>}
          <div className="detail-actions">
            <div className="quantity-picker"><button onClick={() => setQuantity(Math.max(1, quantity - 1))} aria-label="Decrease quantity"><Minus size={14} /></button><span>{quantity}</span><button onClick={() => setQuantity(Math.min(product.stock || 1, quantity + 1))} aria-label="Increase quantity"><Plus size={14} /></button></div>
            <WhatsAppLink product={product} size={size} color={color} quantity={quantity} disabled={orderUnavailable} className={`button button-dark whatsapp-order ${orderUnavailable ? 'button-disabled' : ''}`}>
              {orderUnavailable ? (product.stock ? 'Choose options to order' : 'Currently unavailable') : 'Order via WhatsApp'}
            </WhatsAppLink>
          </div>
          <div className="order-note"><Check size={15} /><span>We'll confirm your order and delivery details with you on WhatsApp.</span></div>
          <div className="detail-accordion"><details><summary>Details & care <Plus size={15} /></summary><p>{product.description} For fit and fabric questions, send us a message before ordering.</p></details><details><summary>Delivery & collection <Plus size={15} /></summary><p>Message us on WhatsApp to confirm delivery availability and collection options in Haroonabad.</p></details></div>
        </div>
      </div>
      {related.length > 0 && <section className="related-section"><SectionHeading eyebrow="In good company" title="You might also like" /><div className="product-grid">{related.map((item, index) => <ProductCard key={item.id} product={item} index={index} />)}</div></section>}
    </main>
  )
}

function ContactForm() {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [sent, setSent] = useState(false)
  const [trap, setTrap] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  useEffect(() => { if (sent && (name || phone || message)) setSent(false) }, [name, phone, message, sent])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (trap) { setSent(true); return } // hidden field filled in = a bot; pretend it worked
    if (phone.replace(/\D/g, '').length < 7) { setError('Please enter a phone number we can reach you on.'); return }
    setSending(true); setError('')
    try {
      await submitEnquiry({ name: name.trim(), phone: phone.trim(), message: message.trim() })
      setSent(true); setName(''); setPhone(''); setMessage('')
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'We could not send your message.') }
    finally { setSending(false) }
  }
  return <form className="footer-contact-form" onSubmit={submit}><input className="hp-field" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={trap} onChange={(event) => setTrap(event.target.value)} /><label className="sr-only" htmlFor="enquiry-name">Your name</label><input id="enquiry-name" required value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" /><label className="sr-only" htmlFor="enquiry-phone">Phone number</label><input id="enquiry-phone" required type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Phone / WhatsApp" /><label className="sr-only" htmlFor="enquiry-message">Your message</label><textarea id="enquiry-message" required value={message} onChange={(event) => setMessage(event.target.value)} placeholder="How can we help?" rows={2} /><button className="button button-gold" disabled={sending}>{sending ? 'Sending…' : sent ? 'Message sent' : 'Send a note'} <ArrowRight size={14} /></button>{error && <span className="footer-form-error" role="alert">{error}</span>}{sent && <span className="footer-form-success" role="status">Thanks — we’ll be in touch.</span>}</form>
}

function Footer() {
  const { settings } = useSettings()
  const tiktok = tiktokUrl(settings.tiktok_handle)
  return <footer className="site-footer"><div className="footer-top page-shell"><div className="footer-brand-col"><Logo light /><p>Good style, no occasion needed.<br />Thoughtful menswear, right here in Haroonabad.</p><a className="footer-social" href={tiktok} target="_blank" rel="noreferrer"><span className="tiktok-glyph">♪</span> Follow @{settings.tiktok_handle} <ArrowUpRight size={14} /></a></div><div className="footer-link-col"><p className="eyebrow">Explore</p><Link to="/collections">Shop all</Link><Link to="/collections?category=Winter%20Clothing">Winter collection</Link><Link to="/collections?category=Jackets%20%26%20Outerwear">Jackets & outerwear</Link><Link to="/collections?category=Bags%20%26%20Accessories">Bags & accessories</Link></div><div className="footer-link-col"><p className="eyebrow">Say hello</p><span><Lines text={settings.address} /></span>{settings.opening_hours && <span><Lines text={settings.opening_hours} /></span>}{settings.phone && <a href={`tel:${settings.phone.replace(/[^\d+]/g, '')}`}>{settings.phone}</a>}<a href={mapsUrl(settings)} target="_blank" rel="noreferrer">Find the store <ArrowUpRight size={13} /></a></div><div className="footer-enquiry"><p className="eyebrow">A question? We're listening.</p><h3>Drop us a note.</h3><ContactForm /></div></div><div className="footer-bottom page-shell"><span>© {new Date().getFullYear()} RC STORE · HAROONABAD, PAKISTAN</span><span>Good style, no occasion needed.</span><a href={tiktok} target="_blank" rel="noreferrer">@{settings.tiktok_handle} <ArrowUpRight size={12} /></a></div></footer>
}

function App() {
  const [products, setProducts] = useState<Product[]>(isSupabaseConfigured ? [] : demoProducts)
  const [banners, setBanners] = useState<Banner[]>([])
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [categoryOrder, setCategoryOrder] = useState<string[]>([])
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    if (!isSupabaseConfigured) return
    Promise.all([fetchProducts(), fetchBanners()])
      .then(([loadedProducts, loadedBanners]) => { setProducts(loadedProducts); setBanners(loadedBanners) })
      .catch((caught: unknown) => setLoadError(caught instanceof Error ? caught.message : 'Could not load store content.'))
      .finally(() => setLoading(false))
    // Category order is optional: stores that have not run the latest schema simply use their product categories.
    fetchCategories().then((rows) => setCategoryOrder(rows.map((row) => row.name))).catch(() => undefined)
  }, [])

  // Only show shelves that have something on them, in the order the owner arranged them.
  const categoryNames = useMemo(() => {
    const inUse = new Set(products.map((item) => item.category).filter(Boolean))
    const ordered = (isSupabaseConfigured ? categoryOrder : defaultCategories).filter((name) => inUse.has(name))
    return [...ordered, ...Array.from(inUse).filter((name) => !ordered.includes(name))]
  }, [products, categoryOrder])

  return <SettingsProvider><AppShell products={products} banners={banners} categoryNames={categoryNames} loading={loading} loadError={loadError} /></SettingsProvider>
}

function AppShell({ products, banners, categoryNames, loading, loadError }: { products: Product[]; banners: Banner[]; categoryNames: string[]; loading: boolean; loadError: string }) {
  const { pathname, hash } = useLocation()
  const { settings } = useSettings()
  useScrollReveal()
  useHeaderScroll()
  useStoreSchema(settings)

  useEffect(() => {
    if (hash) {
      const timer = window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 90)
      return () => window.clearTimeout(timer)
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, hash])

  return <>
    {settings.announcement && <div className="announce-bar" role="status">{settings.announcement}</div>}
    <Header />
    {loadError && <div className="store-alert" role="alert">We couldn't load the live catalogue: {loadError}</div>}
    <div className="route-fade" key={pathname}>
    <Routes>
      <Route path="/" element={<Home products={products} banners={banners} loading={loading} />} />
      <Route path="/collections" element={<Collections products={products} categoryNames={categoryNames} loading={loading} />} />
      <Route path="/products/:slug" element={<ProductDetail products={products} loading={loading} />} />
      <Route path="/admin" element={<Suspense fallback={<main className="admin-setup"><p>Loading dashboard…</p></main>}><Admin /></Suspense>} />
      <Route path="*" element={<main className="empty-state"><p className="eyebrow">A quiet corner</p><h1>Page not found.</h1><Link to="/" className="button button-dark">Back to RC STORE</Link></main>} />
    </Routes>
    </div>
    {loading && <div className="catalog-loading" role="status"><span className="sr-only">Gathering the collection…</span></div>}
    <Footer />
  </>
}

export default App

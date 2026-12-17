import { useEffect } from 'react'

/** Elements that gently rise into view the first time they are scrolled to. */
const REVEAL = [
  '.section-heading', '.product-card', '.editorial-intro', '.editorial-tile', '.winter-banner-content', '.social-intro',
  '.social-tile', '.visit-image', '.visit-copy', '.newsletter-section > div', '.footer-top > div', '.catalog-heading',
  '.product-gallery', '.product-detail-copy', '.related-section',
].join(',')

export function useScrollReveal() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const root = document.documentElement
    root.classList.add('js-rv')
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) { entry.target.setAttribute('data-in', ''); observer.unobserve(entry.target) }
      }
    }, { threshold: 0.08, rootMargin: '0px 0px -5% 0px' })

    // Uses plain attributes (not classes) so React re-rendering an element can never undo the reveal.
    const scan = () => {
      document.querySelectorAll<HTMLElement>(REVEAL).forEach((element) => {
        if (element.hasAttribute('data-rv')) return
        element.setAttribute('data-rv', '')
        if (!element.hasAttribute('data-rv-i')) {
          const peers = Array.from(element.parentElement?.children ?? []).filter((child) => child.matches(REVEAL))
          element.setAttribute('data-rv-i', String(Math.min(Math.max(peers.indexOf(element), 0), 5)))
        }
        observer.observe(element)
      })
    }
    scan()
    const mutations = new MutationObserver(scan)
    mutations.observe(document.getElementById('root') ?? document.body, { childList: true, subtree: true })
    return () => { observer.disconnect(); mutations.disconnect(); root.classList.remove('js-rv') }
  }, [])
}

/** Marks the page as scrolled so the header can gain a soft shadow. */
export function useHeaderScroll() {
  useEffect(() => {
    const root = document.documentElement
    let waiting = false
    const update = () => { root.toggleAttribute('data-scrolled', window.scrollY > 24); waiting = false }
    const onScroll = () => { if (!waiting) { waiting = true; requestAnimationFrame(update) } }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
}

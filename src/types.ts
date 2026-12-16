export type Product = {
  id: string
  name: string
  slug: string
  category: string
  description: string
  price: number
  compare_at_price: number | null
  images: string[]
  sizes: string[]
  colors: string[]
  stock: number
  is_active: boolean
  is_new: boolean
  is_featured: boolean
}

export type Category = {
  id: string
  name: string
  sort_order: number
}

export type Banner = {
  id: string
  title: string
  image_url: string
  link: string
  is_active: boolean
}

export type Enquiry = {
  id: string
  name: string
  phone: string
  message: string
  created_at: string
}

export type ProductInput = Omit<Product, 'id'>

export type StoreSettings = {
  whatsapp_number: string
  phone: string
  address: string
  maps_link: string
  opening_hours: string
  tiktok_handle: string
  hero_title: string
  hero_subtitle: string
  announcement: string
}

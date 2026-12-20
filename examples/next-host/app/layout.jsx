import './shell.css'
import Link from 'next/link'

export const metadata = { title: 'ESMApp · Next.js host' }

export default function Layout({ children }) {
  return <html lang="en"><body>
    <header>Operations Console <span>Next.js</span></header>
    <div className="shell"><nav aria-label="Operations"><Link href="/" prefetch={false}>Overview</Link><Link href="/catalog/products" prefetch={false}>Catalog</Link></nav>
      <div className="content">{children}</div>
    </div>
  </body></html>
}

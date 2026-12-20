import './shell.css'

export const metadata = { title: 'ESMApp · Next.js host' }

export default function Layout({ children }) {
  return <html lang="en"><body>
    <header>Operations Console <span>Next.js</span></header>
    <div className="shell"><nav aria-label="Operations"><a href="/">Overview</a><a href="/catalog/products">Catalog</a></nav>
      <div className="content">{children}</div>
    </div>
  </body></html>
}

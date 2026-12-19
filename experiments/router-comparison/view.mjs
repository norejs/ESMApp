import { createElement as h, useEffect, useId } from 'react'

export const initialRight = '/items/beta'

export function CatalogView({ product, host }) {
  const quantityId = useId()
  useEffect(() => host.ready(), [host])
  const next = '/items/gamma?tag=a&sort=price&tag=b#stock'
  return h('article', null,
    h('h2', null, product.name),
    h('div', { 'data-stock': true }, String(product.stock)),
    h('a', {
      href: host.href(next),
      onClick(event) {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        host.navigate(next)
      },
    }, 'Open Gamma'),
    h('form', {
      onSubmit(event) {
        event.preventDefault()
        host.save(product.id, new FormData(event.currentTarget).get('stock'))
      },
    },
    h('label', { htmlFor: quantityId }, 'Stock'),
    h('input', { key: product.id + ':' + product.stock, id: quantityId, name: 'stock', defaultValue: product.stock }),
    h('button', { type: 'submit' }, 'Save')))
}

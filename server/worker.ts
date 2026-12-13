import assets from 'virtual:ledger-assets'
import { handleVault } from './vault-api.ts'
import type { VaultDatabase } from './vault-api.ts'

export default {
  async fetch(request: Request, env: { DB?: VaultDatabase }): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/ledger') return handleVault(request, env.DB)
    const asset = assets[pathname === '/' ? '/index.html' : pathname]
    if (!asset || (request.method !== 'GET' && request.method !== 'HEAD'))
      return new Response('Not found', { status: 404 })
    return new Response(request.method === 'HEAD' ? null : asset.body, {
      headers: {
        'Content-Type': asset.contentType,
        'Cache-Control': pathname.startsWith('/assets/')
          ? 'private, max-age=31536000, immutable'
          : 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      },
    })
  },
}

import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    {
      name: 'ledger-content-policy',
      apply: 'build',
      transformIndexHtml() {
        return [
          {
            tag: 'meta',
            attrs: {
              'http-equiv': 'Content-Security-Policy',
              content: `default-src 'self'; connect-src ${mode === 'synced' ? "'self'" : "'none'"}; object-src 'none'; base-uri 'none'; form-action 'none'`,
            },
            injectTo: 'head-prepend',
          },
        ]
      },
    },
  ],
}))

declare module 'virtual:ledger-assets' {
  const assets: Record<string, { contentType: string; body: string } | undefined>
  export default assets
}

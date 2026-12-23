export async function syncWorker(workers: ServiceWorkerContainer, base: string) {
  const scope = new URL('./', base).href
  const script = new URL('sw.js', scope).href
  const current = await workers.getRegistration(scope)
  if (current?.scope === scope) {
    if (current.installing || current.waiting) return
    if (current.active?.scriptURL === script) {
      // WebKit's background check may lack the proxy cookie. Use the page's session on launch and reconnect.
      await current.update()
      return
    }
  }
  await workers.register(script, { scope, updateViaCache: 'none' })
}

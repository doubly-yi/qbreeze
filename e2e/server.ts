import { createServer, preview } from 'vite'

export default async function setup() {
  const options = { host: '127.0.0.1', port: 4197, strictPort: true }
  if (process.env.QBREEZE_BUILT === '1') {
    const server = await preview({ preview: options, logLevel: 'error' })
    return () => server.close()
  }
  const server = await createServer({ server: options, logLevel: 'error' })
  await server.listen()
  return () => server.close()
}

import fs from "fs"
import os from "os"
import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv, type Connect, type Plugin } from "vite"
import { inspectAttr } from 'kimi-plugin-inspect-react'

const BLOG_ASSETS_PREFIX = '/blog-public'

const MIME: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.avif': 'image/avif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.pdf': 'application/pdf', '.json': 'application/json', '.txt': 'text/plain',
}

// Local-only: serves a blog's public folder (BLOG_PUBLIC_DIR) at /blog-public so the
// Blog preview can resolve post images such as /static/images/... while you write.
function blogAssets(publicDir: string | undefined): Plugin {
  const root = publicDir ? path.resolve(publicDir.replace(/^~(?=$|\/)/, os.homedir())) : undefined
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    if (!root || !req.url?.startsWith(`${BLOG_ASSETS_PREFIX}/`)) return next()
    const relative = decodeURIComponent(req.url.slice(BLOG_ASSETS_PREFIX.length).split('?')[0])
    const file = path.join(root, path.normalize(relative))
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.statusCode = 404
      return res.end()
    }
    res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream')
    res.setHeader('Cache-Control', 'no-cache')
    fs.createReadStream(file).pipe(res)
  }
  return {
    name: 'blog-assets',
    config: () => ({ define: { 'import.meta.env.VITE_BLOG_ASSET_BASE': JSON.stringify(root ? BLOG_ASSETS_PREFIX : '') } }),
    configureServer: (server) => { server.middlewares.use(middleware) },
    configurePreviewServer: (server) => { server.middlewares.use(middleware) },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    base: './',
    plugins: [inspectAttr(), react(), blogAssets(env.BLOG_PUBLIC_DIR)],
    server: {
      port: 3000,
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  }
});

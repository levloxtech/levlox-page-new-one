import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

function contentApiPlugin(): Plugin {
  const contentFilePath = path.resolve(process.cwd(), 'src/data/liveContent.json')
  const publicContentFilePath = path.resolve(process.cwd(), 'public/liveContent.json')

  const readContent = () => {
    try {
      if (fs.existsSync(contentFilePath)) {
        return JSON.parse(fs.readFileSync(contentFilePath, 'utf-8'))
      }
    } catch (e) {
      console.error('Error reading liveContent.json:', e)
    }
    return null
  }

  const writeContent = (data: unknown) => {
    try {
      const jsonStr = JSON.stringify(data, null, 2)
      fs.writeFileSync(contentFilePath, jsonStr, 'utf-8')
      fs.writeFileSync(publicContentFilePath, jsonStr, 'utf-8')
      return true
    } catch (e) {
      console.error('Error writing liveContent.json:', e)
      return false
    }
  }

  return {
    name: 'levlox-content-api',
    configureServer(server) {
      server.middlewares.use('/api/content', (req, res, next) => {
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

        if (req.method === 'OPTIONS') {
          res.statusCode = 200
          res.end()
          return
        }

        if (req.method === 'GET') {
          const content = readContent() || {}
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 200
          res.end(JSON.stringify(content))
          return
        }

        if (req.method === 'POST') {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', () => {
            try {
              const incoming = JSON.parse(body)
              const current = readContent() || {}
              const merged = { ...current, ...incoming }
              writeContent(merged)
              res.setHeader('Content-Type', 'application/json')
              res.statusCode = 200
              res.end(JSON.stringify({ success: true, data: merged }))
            } catch {
              res.statusCode = 400
              res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }))
            }
          })
          return
        }

        next()
      })

      // File upload handler for videos and thumbnails
      server.middlewares.use('/api/upload', (req, res, next) => {
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-filename')

        if (req.method === 'OPTIONS') {
          res.statusCode = 200
          res.end()
          return
        }

        if (req.method === 'POST') {
          try {
            const rawHeaderName = req.headers['x-filename']
            let originalName = 'uploaded_media'
            if (typeof rawHeaderName === 'string') {
              originalName = decodeURIComponent(rawHeaderName).replace(/[^a-zA-Z0-9._-]/g, '_')
            }
            const ext = path.extname(originalName) || '.mp4'
            const base = path.basename(originalName, ext)
            const uniqueFilename = `${base}_${Date.now()}${ext}`

            const uploadsDir = path.resolve(process.cwd(), 'public/uploads')
            if (!fs.existsSync(uploadsDir)) {
              fs.mkdirSync(uploadsDir, { recursive: true })
            }

            const targetFilePath = path.join(uploadsDir, uniqueFilename)
            const writeStream = fs.createWriteStream(targetFilePath)

            req.pipe(writeStream)

            writeStream.on('finish', () => {
              const stats = fs.statSync(targetFilePath)
              res.setHeader('Content-Type', 'application/json')
              res.statusCode = 200
              res.end(
                JSON.stringify({
                  success: true,
                  url: `/uploads/${uniqueFilename}`,
                  filename: uniqueFilename,
                  size: stats.size,
                })
              )
            })

            writeStream.on('error', (err) => {
              console.error('Upload stream error:', err)
              res.statusCode = 500
              res.end(JSON.stringify({ success: false, error: 'Failed to write upload' }))
            })
          } catch (e: any) {
            console.error('Upload error:', e)
            res.statusCode = 500
            res.end(JSON.stringify({ success: false, error: e?.message || 'Server error' }))
          }
          return
        }

        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), contentApiPlugin()],
  server: {
    host: true,
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) {
              return 'vendor-react';
            }
            return 'vendor';
          }
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
})

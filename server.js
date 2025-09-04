// kami-hiko-ki: minimum file uploader webapp & server CLI
const http = require('http')
const fs = require('fs')
const path = require('path')
const url = require('url')

const UPLOAD_DIR = process.argv[2] || 'uploads'
const uploadDirAbs = path.resolve(UPLOAD_DIR)
if (!fs.existsSync(uploadDirAbs)) fs.mkdirSync(uploadDirAbs)
let accessLog = []
let MAX_UPLOAD_SIZE = 10 * 1024 * 1024 // 10MB (default)

const serveFile = (res, filePath, contentType) => {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404)
      res.end('Not found')
    } else {
      res.writeHead(200, { 'Content-Type': contentType })
      res.end(data)
    }
  })
}

const parseMultipart = (req, boundary) =>
  new Promise((resolve) => {
    let data = ''
    req.on('data', (chunk) => (data += chunk))
    req.on('end', () => {
      const parts = data.split('--' + boundary)
      for (const part of parts) {
        if (part.includes('filename="')) {
          const match = part.match(/filename="([^"]+)"/)
          const filename = match ? match[1] : 'file'
          const body = part.split('\r\n\r\n')[1]
          const fileData = body ? body.split('\r\n--')[0] : ''
          resolve({ filename, buffer: Buffer.from(fileData, 'binary') })
          return
        }
      }
      resolve(null)
    })
  })

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true)
  // CORS: only allow admin UI from localhost
  if (parsedUrl.pathname === '/api/accesslog') {
    if (
      req.headers.origin &&
      req.headers.origin.startsWith('http://localhost')
    ) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin)
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(accessLog))
    return
  }
  if (parsedUrl.pathname === '/api/setdir' && req.method === 'POST') {
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', () => {
      try {
        const { dir } = JSON.parse(body)
        const newDir = path.resolve(dir)
        if (!fs.existsSync(newDir)) fs.mkdirSync(newDir)
        console.log(`[setdir] Upload directory changed: ${newDir}`)
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true, dir: newDir }))
      } catch {
        res.writeHead(400)
        res.end()
      }
    })
    return
  }
  if (parsedUrl.pathname === '/api/setmaxsize' && req.method === 'POST') {
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', () => {
      try {
        const { maxSize } = JSON.parse(body)
        if (typeof maxSize === 'number' && maxSize > 0 && maxSize < 1000) {
          MAX_UPLOAD_SIZE = maxSize * 1024 * 1024
          console.log(`[setmaxsize] Max upload size: ${MAX_UPLOAD_SIZE} bytes`)
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ ok: true, maxSize: MAX_UPLOAD_SIZE }))
        } else {
          res.writeHead(400)
          res.end()
        }
      } catch {
        res.writeHead(400)
        res.end()
      }
    })
    return
  }
  if (parsedUrl.pathname === '/api/upload' && req.method === 'POST') {
    const contentType = req.headers['content-type'] || ''
    const boundary = contentType.split('boundary=')[1]
    if (!boundary) {
      res.writeHead(400)
      res.end('No boundary')
      return
    }
    let size = 0
    let file = null
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_UPLOAD_SIZE) {
        res.writeHead(413)
        res.end('File too large')
        req.destroy()
      }
    })
    file = await parseMultipart(req, boundary)
    if (file) {
      if (file.buffer.length > MAX_UPLOAD_SIZE) {
        res.writeHead(413)
        res.end('File too large')
        return
      }
      const savePath = path.join(uploadDirAbs, file.filename)
      fs.writeFileSync(savePath, file.buffer)
      const info = {
        filename: file.filename,
        path: savePath,
        time: new Date().toISOString(),
        ip: req.socket.remoteAddress,
      }
      accessLog.push(info)
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ ok: true, info }))
    } else {
      res.writeHead(400)
      res.end('No file')
    }
    return
  }
  // Static files
  if (parsedUrl.pathname === '/' || parsedUrl.pathname === '/upload.html') {
    serveFile(res, path.join(__dirname, 'public', 'upload.html'), 'text/html')
    return
  }
  if (parsedUrl.pathname === '/admin.html') {
    serveFile(res, path.join(__dirname, 'public', 'admin.html'), 'text/html')
    return
  }
  if (parsedUrl.pathname.startsWith('/public/')) {
    const filePath = path.join(__dirname, parsedUrl.pathname)
    const ext = path.extname(filePath)
    const type =
      ext === '.css'
        ? 'text/css'
        : ext === '.js'
        ? 'application/javascript'
        : 'text/plain'
    serveFile(res, filePath, type)
    return
  }
  // Show usage for non-browser (curl etc)
  if (
    req.method === 'GET' &&
    req.headers['user-agent'] &&
    req.headers['user-agent'].toLowerCase().includes('curl')
  ) {
    res.writeHead(200, { 'Content-Type': 'text/plain' })
    res.end(
      `kami-hiko-ki: Minimal file uploader CLI\n\nUsage:\n  curl -F file=@yourfile http://localhost:${PORT}/api/upload\n  # Change upload dir: curl -X POST -H "Content-Type: application/json" -d '{"dir":"uploads"}' http://localhost:${PORT}/api/setdir\n  # Change max upload size: curl -X POST -H "Content-Type: application/json" -d '{"maxSize":10}' http://localhost:${PORT}/api/setmaxsize\n  # Get access log: curl http://localhost:${PORT}/api/accesslog\n\nSee README.md for details.`
    )
    return
  }
  res.writeHead(404)
  res.end('Not found')
})

const PORT = process.env.PORT || 3000
server.listen(PORT, () => {
  console.log(`Server running: http://localhost:${PORT}`)
  console.log(`Upload dir: ${uploadDirAbs}`)
  console.log(`Admin: http://localhost:${PORT}/admin.html`)
})

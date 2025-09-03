// ミニマムな Node.js ファイルサーバー
const express = require('express')
const multer = require('multer')
const cors = require('cors')
const path = require('path')
const fs = require('fs')
const yargs = require('yargs')

const argv = yargs.option('dir', {
  alias: 'd',
  type: 'string',
  default: 'uploads',
  describe: '保存ディレクトリ',
}).argv

const UPLOAD_DIR = path.resolve(argv.dir)
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR)

const app = express()
const upload = multer({ dest: UPLOAD_DIR })
let accessLog = []

// CORS: admin画面のみlocalhost許可
app.use('/admin', cors({ origin: 'http://localhost:3000' }))

// 静的ファイル
app.use(express.static(path.join(__dirname, 'public')))

// ファイルアップロード
app.post('/api/upload', upload.single('file'), (req, res) => {
  const info = {
    filename: req.file.originalname,
    path: req.file.path,
    time: new Date().toISOString(),
    ip: req.ip,
  }
  accessLog.push(info)
  res.json({ ok: true, info })
})

// アクセス履歴取得（admin用）
app.get('/api/accesslog', (req, res) => {
  res.json(accessLog)
})

// 保存ディレクトリ変更（admin用）
app.post('/api/setdir', express.json(), (req, res) => {
  const dir = req.body.dir
  if (dir) {
    const newDir = path.resolve(dir)
    if (!fs.existsSync(newDir)) fs.mkdirSync(newDir)
    upload.dest = newDir
    res.json({ ok: true, dir: newDir })
  } else {
    res.status(400).json({ ok: false })
  }
})

const PORT = process.env.PORT || 3000
app.listen(PORT, () => {
  console.log(`Server running: http://localhost:${PORT}`)
  console.log(`Upload dir: ${UPLOAD_DIR}`)
})

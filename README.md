# kami-hiko-ki

A minimum file uploader webapp and server CLI for temporary file sharing.

## Features

- Pure Node.js (no external dependencies)
- File upload, access log, change upload directory, admin web UI
- CORS: only admin UI is allowed from localhost
- Maximum upload size can be set from admin UI
- All logs and messages are in English

## Usage

### Start

```sh
node server.js [upload-directory]
# Example: node server.js uploads
```

### Access

- Upload UI: [http://localhost:3000/upload.html](http://localhost:3000/upload.html)
- Admin UI: [http://localhost:3000/admin.html](http://localhost:3000/admin.html)

### API

- POST `/api/upload` : File upload (multipart/form-data)
- GET `/api/accesslog` : Get access log (for admin UI)
- POST `/api/setdir` : Change upload directory (admin UI, JSON `{dir: "..."}`)
- POST `/api/setmaxsize` : Change max upload size (admin UI, JSON `{maxSize: <MB>}`)

## Notes

- Access log is in-memory only (reset on server restart)
- Upload history is stored in sessionStorage on upload UI
- Intended to be used with ngrok for temporary external access
- Designed for cases where you want to receive files directly from guest PCs without authentication (temporary server)

---

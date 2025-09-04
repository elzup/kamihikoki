# Minimal Node.js File Upload Server (No external deps)

## Features

- Node.js 標準モジュールのみ（npm 不要）
- ファイルアップロード・履歴・保存ディレクトリ変更・管理画面
- CORS は管理画面のみ localhost 許可

## Usage

### 起動

```sh
node server.js [保存ディレクトリ名]
# 例: node server.js uploads
```

### アクセス

- アップロード画面: [http://localhost:3000/upload.html](http://localhost:3000/upload.html)
- 管理画面: [http://localhost:3000/admin.html](http://localhost:3000/admin.html)

### API

- POST `/api/upload` : ファイルアップロード（multipart/form-data）
- GET `/api/accesslog` : アクセス履歴取得（管理画面用）
- POST `/api/setdir` : 保存ディレクトリ変更（管理画面用, JSON `{dir: "..."}`）

## 備考

- 履歴はメモリ上のみ（サーバー再起動で消えます）
- アップロード履歴はアップロード画面で sessionStorage に保存
- 外部アクセスは ngrok などで一時的に許可可能

---

旧: Python サーバーは `server.py` を参照

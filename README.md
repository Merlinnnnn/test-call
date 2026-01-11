# Call Station (React + Express)

UI t?m cho g?i video v? g?i ?i?n (WebRTC n?i b?), kh?ng d?ng d?ch v? b?n th? ba. Backend Express ch? cung c?p endpoint tr?ng th?i v? nh?t k? demo.

## C?u tr?c
- `client/`: React (Vite)
- `server/`: Express

## C?i ??t (?? ch?y)
```bash
npm create vite@latest client -- --template react
cd client
npm install
cd ../server
npm init -y
npm install express cors
```

## Ch?y d? ?n
### Backend
```bash
cd server
npm run dev
```
Server ch?y t?i `http://localhost:4000`.

### Frontend
```bash
cd client
npm run dev
```
M?c ??nh Vite ch?y t?i `http://localhost:5173`.

## Endpoint backend
- `GET /api/status`: tr? tr?ng th?i + uptime
- `GET /api/logs`: tr? danh s?ch log demo
- `POST /api/logs`: ghi log demo

## Ghi ch?
- FE d?ng `getUserMedia` ?? b?t/t?t camera/mic, m? ph?ng phi?n g?i.
- Kh?ng d?ng SDK hay d?ch v? g?i t? b?n th? ba.

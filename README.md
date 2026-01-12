# Call Station (React + Express)

Temporary UI for 1-1 calls using local WebRTC (LAN only). Rooms are stored in memory on the backend; restart the server or container to reset.

## Structure
- `client/`: React (Vite)
- `server/`: Express + WebSocket signaling

## Install (already executed)
```bash
npm create vite@latest client -- --template react
cd client
npm install
cd ../server
npm init -y
npm install express cors ws selfsigned
```

## HTTPS certificates (required for camera/mic on LAN)
Generate a self-signed cert and include your LAN IP in SAN:
```bash
cd server
$env:CERT_HOSTS="192.168.100.138"
npm run cert
```

The certs are written to `certs/localhost.key` and `certs/localhost.crt`.

## Run (local dev)
### Backend
```bash
cd server
npm run dev
```

### Frontend
```bash
cd client
npm run dev -- --host
```

If you need HTTPS for LAN testing, enable it explicitly:
```bash
cd client
$env:VITE_HTTPS="1"
npm run dev -- --host
```

Vite runs HTTPS and proxies `/api` + `/ws` to `http://localhost:4000` in dev.

LAN dev access:
- `https://<host-ip>:5173`
- Accept the self-signed certificate warning once

## Run with Docker (LAN)
```bash
docker compose up --build
```

Access from another device in the same LAN:
- Find host IP (example `192.168.1.10`)
- Open `https://192.168.1.10:8443`
- Accept the self-signed certificate warning once

## How to test 1-1 room call
1. Open the web on two devices in the same LAN.
2. On device A, click "Create room" and share the room id.
3. On device B, paste the room id and click "Join".
4. Allow camera/mic permissions on both devices.

## Backend endpoints
- `GET /api/status`: status + uptime
- `POST /api/rooms`: create a room (in memory)
- `GET /api/rooms/:roomId`: room info
- `GET /api/logs`: demo log list
- `POST /api/logs`: add demo log

## Notes
- Rooms are in-memory only (restart = data lost).
- WebRTC is configured for LAN only (no STUN/TURN).

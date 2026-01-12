import fs from "fs"
import path from "path"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

const certDir = path.resolve(__dirname, "..", "certs")
const keyPath = path.join(certDir, "localhost.key")
const certPath = path.join(certDir, "localhost.crt")

const getHttpsConfig = () => {
  if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
    return false
  }
  return {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  }
}

const shouldUseHttps = () =>
  process.env.VITE_HTTPS === "1" || process.env.HTTPS === "true"

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  server:
    command === "serve"
      ? {
          host: true,
          https: shouldUseHttps() ? getHttpsConfig() : false,
          proxy: {
            "/api": "http://localhost:4000",
            "/ws": {
              target: "ws://localhost:4000",
              ws: true,
            },
          },
        }
      : undefined,
}))

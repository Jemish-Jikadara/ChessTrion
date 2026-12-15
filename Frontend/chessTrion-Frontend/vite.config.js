import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const projectRoot = dirname(fileURLToPath(import.meta.url))
const piecesDirectory = resolve(projectRoot, '..', '..', 'Final_Pieces')
const backendPiecesDirectory = resolve(
  projectRoot,
  '..',
  '..',
  'Backend',
  'chessTrion-Backend',
  'public',
  'images',
  'pieces'
)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    fs: {
      allow: [projectRoot, piecesDirectory, backendPiecesDirectory],
    },
  },
})

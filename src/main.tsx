import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AppLockGate } from './ui/AppLockGate.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppLockGate>
      <App />
    </AppLockGate>
  </StrictMode>,
)

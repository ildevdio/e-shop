import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './services/tenantSetup'
import App from './App.tsx'
import { useSistemaStore } from './store/sistemaStore'
import { instalarInterceptoresDeSessao } from './services/sessao'

// 401 com token = sessão vencida: manda para o login da empresa antes de renderizar.
instalarInterceptoresDeSessao()

useSistemaStore.getState().aplicarTema()
useSistemaStore.getState().carregar()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

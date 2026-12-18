import axios from 'axios';
import { useAuthStore } from '../store/authStore';

/**
 * Duas sessões com prazos diferentes:
 *
 * - **Empresa (3 dias)**: lembra em qual tenant o cliente estava, para o
 *   levarmos de volta ao login DAQUELA empresa quando a sessão de usuário
 *   vencer. Fica no navegador, sem credencial.
 * - **Usuário (8h)**: o JWT emitido pela API (`AuthService`, 8 horas), que
 *   é a credencial real.
 */
const CHAVE_EMPRESA = 'empresaSessao';
export const TTL_EMPRESA_MS = 3 * 24 * 60 * 60 * 1000;

/** Renova a sessão da empresa por mais 3 dias. */
export function registrarEmpresaSessao(slug: string) {
  try {
    localStorage.setItem(CHAVE_EMPRESA, JSON.stringify({ slug, expiraEm: Date.now() + TTL_EMPRESA_MS }));
  } catch {
    // armazenamento indisponível
  }
}

/** Slug da empresa lembrada, ou null se nunca acessou / passou dos 3 dias. */
export function empresaSessao(): string | null {
  try {
    const raw = localStorage.getItem(CHAVE_EMPRESA);
    if (!raw) return null;
    const dados = JSON.parse(raw);
    if (!dados?.slug || typeof dados.expiraEm !== 'number' || dados.expiraEm < Date.now()) {
      localStorage.removeItem(CHAVE_EMPRESA);
      return null;
    }
    return dados.slug;
  } catch {
    return null;
  }
}

/** O JWT guardado no navegador já passou da validade? (exp em segundos) */
export function tokenExpirado(token: string | null): boolean {
  if (!token) return true;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

let redirecionando = false;

/**
 * Sessão de usuário vencida (401): limpa o token e leva ao login da empresa da
 * URL atual - a empresa continua lembrada por 3 dias se não houver slug na URL.
 */
export function tratarSessaoExpirada() {
  if (redirecionando || typeof window === 'undefined') return;
  if (window.location.pathname.endsWith('/login')) return;

  redirecionando = true;
  const slug = window.location.pathname.split('/')[1] || empresaSessao() || '';
  try {
    useAuthStore.getState().logout();
  } catch {
    // store ainda não inicializado
  }
  window.location.assign(slug ? `/${slug}/login` : '/login');
}

/**
 * Qualquer resposta 401 de chamada que levava Authorization = token vencido.
 * Cobre axios (serviços) e fetch (páginas) sem tocar em cada chamada.
 */
export function instalarInterceptoresDeSessao() {
  axios.interceptors.response.use(undefined, (erro) => {
    if (erro?.response?.status === 401) {
      const headers = erro.config?.headers;
      const auth = headers?.Authorization
        ?? headers?.authorization
        ?? (typeof headers?.get === 'function' ? headers.get('Authorization') : null);
      if (auth) tratarSessaoExpirada();
    }
    return Promise.reject(erro);
  });

  const fetchOriginal = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const resposta = await fetchOriginal(input, init);
    if (resposta.status === 401) {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      if (headers.has('Authorization')) tratarSessaoExpirada();
    }
    return resposta;
  };
}

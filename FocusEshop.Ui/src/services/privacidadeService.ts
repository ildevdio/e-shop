import axios from 'axios';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api/Privacidade';

export interface PoliticaPrivacidade {
  id: number;
  empresaId: number;
  versao: string;
  texto: string;
  controladorNome?: string | null;
  controladorContato?: string | null;
  encarregadoNome?: string | null;
  encarregadoEmail?: string | null;
  encarregadoTelefone?: string | null;
  atualizadoEm: string;
}

export interface SalvarPoliticaDto {
  versao: string;
  texto: string;
  controladorNome?: string;
  controladorContato?: string;
  encarregadoNome?: string;
  encarregadoEmail?: string;
  encarregadoTelefone?: string;
}

export interface ConsentimentoDto {
  clienteId?: number;
  pedidoId?: number;
  cpfCnpj?: string;
  finalidade: string;
  baseLegal: string;
  versaoPolitica: string;
  origem: string;
  aceito: boolean;
}

/**
 * Busca a política de privacidade da loja atual.
 * Endpoint público (AllowAnonymous) — a vitrine precisa ler sem login.
 */
export async function getPoliticaPrivacidade(): Promise<PoliticaPrivacidade | null> {
  try {
    const response = await axios.get(`${API_URL}/politica`);
    return response.data;
  } catch {
    return null;
  }
}

/**
 * Salva/atualiza o aviso de privacidade da loja.
 * Endpoint autenticado — só admin da loja pode mudar.
 */
export async function salvarPolitica(dto: SalvarPoliticaDto): Promise<PoliticaPrivacidade> {
  const response = await axios.put(`${API_URL}/politica`, dto);
  return response.data;
}

/**
 * Registra o consentimento do titular (art. 8º LGPD).
 * Endpoint público — o checkout da loja não exige login.
 */
export async function registrarConsentimento(dto: ConsentimentoDto): Promise<void> {
  await axios.post(`${API_URL}/consentimentos`, dto);
}
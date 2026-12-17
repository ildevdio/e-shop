import axios from 'axios';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api';

export interface CobrarCartaoDto {
  tokenCartao: string;
  formaProvedor?: string;
  parcelas?: number;
}

export interface CobrarCartaoResultado {
  ok: boolean;
  mensagem: string;
  tentativaId?: number;
}

/**
 * Envia o token do cartão para o servidor processar a cobrança.
 * Endpoint: POST /api/Pagamentos/pedido/{id}
 */
export async function cobrar(pedidoId: number, dto: CobrarCartaoDto): Promise<CobrarCartaoResultado> {
  try {
    const response = await axios.post(`${API_URL}/Pagamentos/pedido/${pedidoId}`, dto, {
      headers: { 'Content-Type': 'application/json' },
    });
    return { ok: true, mensagem: 'Pagamento aprovado', tentativaId: response.data.tentativaId };
  } catch (e: unknown) {
    if (axios.isAxiosError(e) && e.response) {
      const data = e.response.data as { message?: string; situacao?: string; tentativaId?: number };
      return { ok: false, mensagem: data.message || data.situacao || 'Não foi possível processar o pagamento.', tentativaId: data.tentativaId };
    }
    return { ok: false, mensagem: 'Erro de conexão com o servidor de pagamentos.' };
  }
}
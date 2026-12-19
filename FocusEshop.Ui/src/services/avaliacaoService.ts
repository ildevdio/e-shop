import axios from 'axios';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api/Produtos';

export interface AvaliacaoProduto {
  id: number;
  nome: string;
  nota: number;
  comentario: string | null;
  fotos: string[];
  criadoEm: string;
}

export interface ResumoAvaliacoes {
  total: number;
  media: number;
  distribuicao: Record<string, number>;
  itens: AvaliacaoProduto[];
}

export const RESUMO_VAZIO: ResumoAvaliacoes = { total: 0, media: 0, distribuicao: {}, itens: [] };

export const avaliacaoService = {
  async listar(produtoId: number): Promise<ResumoAvaliacoes> {
    try {
      const { data } = await axios.get(`${API_URL}/${produtoId}/avaliacoes`);
      return {
        total: data?.total ?? 0,
        media: data?.media ?? 0,
        distribuicao: data?.distribuicao ?? {},
        itens: Array.isArray(data?.itens) ? data.itens : [],
      };
    } catch (error) {
      console.error('Erro ao buscar avaliações', error);
      return RESUMO_VAZIO;
    }
  },

  async criar(
    produtoId: number,
    dto: { nome: string; nota: number; comentario?: string; fotos?: string[] },
  ): Promise<{ ok: boolean; mensagem?: string }> {
    try {
      await axios.post(`${API_URL}/${produtoId}/avaliacoes`, dto);
      return { ok: true };
    } catch (error) {
      const mensagem = axios.isAxiosError(error) && error.response?.data?.message
        ? String(error.response.data.message)
        : 'Não foi possível enviar sua avaliação.';
      console.error('Erro ao enviar avaliação', error);
      return { ok: false, mensagem };
    }
  },
};

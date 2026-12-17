import axios from 'axios';
import type { LinktreeFilial } from '../types/linktree';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api/Configuracoes';

/**
 * Filiais da rede, do jeito que a página pública precisa enxergar.
 *
 * O endpoint é anônimo e devolve só nome, cidade, logo e slug. Ele existe
 * para o bloco "outras filiais" da página de links, que é pública e precisa
 * saber o slug de cada loja para montar o endereço.
 *
 * A mesma chamada alimenta a prévia no painel, e é por isso que ela é
 * anônima e não a versão autenticada: se a prévia usasse a versão de painel,
 * ela estaria desenhando outra coisa que não é a página que o cliente abre.
 * Uma prévia feita de outra fonte de dados não é uma prévia, é um desenho.
 *
 * Falha devolve lista vazia. O bloco de filiais configurado numa loja sem
 * filiais também é lista vazia, e os dois casos são indistinguíveis para quem
 * olha a página — que é o lugar certo para esconder essa diferença.
 */
export const linktreeService = {
  filiaisPublicas: async (): Promise<LinktreeFilial[]> => {
    try {
      const response = await axios.get(`${API_URL}/filiais-publicas`);
      return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
      console.error('Erro ao buscar filiais para a página de links', error);
      return [];
    }
  },
};

/**
 * Contrato do futuro agente de IA no frontend.
 *
 * Ainda não há backend - este arquivo fixa os tipos e o ponto de chamada
 * (`POST /api/Agente/conversar`) para as telas futuras não inventarem cada
 * uma o seu formato. Nada aqui executa ação por conta própria: sugestões
 * viram links/ações comuns da UI, com as permissões do usuário.
 */

export interface AgenteIaMensagem {
  autor: 'usuario' | 'agente';
  texto: string;
  em: string;
}

export interface AgenteIaAcao {
  nome: string;
  parametros: Record<string, string>;
}

export interface AgenteIaResposta {
  texto: string;
  acoes?: AgenteIaAcao[];
}

export const agenteService = {
  /** true quando o backend expuser o endpoint do agente. */
  disponivel: false,

  async conversar(_historico: AgenteIaMensagem[], _mensagem: string): Promise<AgenteIaResposta | null> {
    // Quando o backend existir:
    //   POST ${API_URL}/Agente/conversar { historico, mensagem }
    return null;
  },
};

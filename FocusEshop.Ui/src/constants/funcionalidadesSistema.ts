/**
 * Funcionalidades do sistema que podem ser liberadas para um setor.
 *
 * O nome é o que vai gravado em `Setor.Categorias` (separado por ";" no banco,
 * formato antigo mantido por compatibilidade). Os grupos espelham os módulos
 * reais da navegação - se uma área nova aparecer no menu, ela entra aqui.
 */
export interface FuncionalidadeSistema {
  nome: string;
  grupo: string;
}

export const FUNCIONALIDADES_SISTEMA: FuncionalidadeSistema[] = [
  // Geral
  { nome: 'Dashboard', grupo: 'Geral' },
  { nome: 'Catálogo', grupo: 'Geral' },

  // Atendimento (WhatsApp)
  { nome: 'Atendimento', grupo: 'Atendimento' },
  { nome: 'Atendimentos', grupo: 'Atendimento' },
  { nome: 'Contatos', grupo: 'Atendimento' },

  // Comercial / vendas
  { nome: 'Promoções', grupo: 'Comercial' },
  { nome: 'Cupons', grupo: 'Comercial' },
  { nome: 'Pedidos', grupo: 'Comercial' },
  { nome: 'Clientes', grupo: 'Comercial' },
  { nome: 'Prospecção', grupo: 'Comercial' },

  // Operação
  { nome: 'Separação', grupo: 'Operação' },
  { nome: 'Conferência', grupo: 'Operação' },
  { nome: 'Logística', grupo: 'Operação' },
  { nome: 'Entregas', grupo: 'Operação' },
  { nome: 'Transferências', grupo: 'Operação' },
  { nome: 'Impressão', grupo: 'Operação' },

  // Financeiro
  { nome: 'Financeiro', grupo: 'Financeiro' },
  { nome: 'Títulos', grupo: 'Financeiro' },
  { nome: 'Bloqueio de Clientes', grupo: 'Financeiro' },

  // Relatórios
  { nome: 'Relatórios', grupo: 'Relatórios' },

  // Comunicação
  { nome: 'Chat Interno', grupo: 'Comunicação' },
  { nome: 'Mural da Empresa', grupo: 'Comunicação' },

  // Sistema
  { nome: 'Configurações', grupo: 'Sistema' },
  { nome: 'Personalizar loja', grupo: 'Sistema' },
  { nome: 'Usuários', grupo: 'Sistema' },
  { nome: 'Permissões', grupo: 'Sistema' },
];

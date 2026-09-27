using System.ComponentModel.DataAnnotations;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Um trabalho de impressão: "a etiqueta X do pedido Y ainda não saiu".
    ///
    /// A fila existe por causa de uma assimetria que nenhum navegador resolve.
    /// Quem pede a etiqueta e quem imprime a etiqueta não são a mesma máquina:
    /// o operador separa na bancada e a etiqueta sai na estação de conferência,
    /// ou na térmica do depósito. E o pedido de "imprima isto" precisa sobreviver
    /// a uma queda de rede no meio do caminho - o papel já está no rolo.
    ///
    /// Por isso o registro é da fila e não da tela. Um clique que não vira
    /// registro não acontece: a etiqueta simplesmente não existe para ninguém.
    /// </summary>
    public class ImpressaoJob : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        /// <summary>
        /// <c>Expedicao</c> ou <c>Produto</c>. Tem que casar com
        /// <see cref="EtiquetaModelo.Tipo"/>.
        /// </summary>
        [Required]
        [StringLength(20)]
        public string Tipo { get; set; } = "Produto";

        public int PedidoId { get; set; }
        public Pedido? Pedido { get; set; }

        /// <summary>
        /// Item que a etiqueta descreve. Uma etiqueta por item, e não uma
        /// etiqueta com todas as linhas: o operador bipa o que está na caixa, e
        /// uma etiqueta com seis linhas não diz qual linha é a caixa.
        /// </summary>
        public int ItemPedidoId { get; set; }
        public ItemPedido? ItemPedido { get; set; }

        public int EtiquetaModeloId { get; set; }
        public EtiquetaModelo? EtiquetaModelo { get; set; }

        /// <summary>
        /// <c>Pendente</c>, <c>Processando</c>, <c>Impresso</c>, <c>Erro</c> ou
        /// <c>Cancelado</c>.
        ///
        /// É token de concorrência: dois agentes podem puxar o mesmo rolo ao
        /// mesmo tempo, e sem token o segundo sobrescreveria o primeiro e os
        /// dois sairiam da tela achando que imprimiram.
        /// </summary>
        [Required]
        [StringLength(20)]
        public string Status { get; set; } = "Pendente";

        public int Tentativas { get; set; }

        [StringLength(120)]
        public string? Impressora { get; set; }

        [StringLength(500)]
        public string? ErroMensagem { get; set; }

        /// <summary>
        /// Reimpressão é sempre justificada por escrito. A segunda etiqueta do
        /// mesmo item é indistinguível da primeira no papel - mesmo número, mesmo
        /// código de barras - e sem o motivo registrado ninguém consegue dizer
        /// depois qual delas foi colada na caixa.
        /// </summary>
        [StringLength(200)]
        public string? ReimpressaoMotivo { get; set; }

        /// <summary>
        /// Job original, quando este é uma reimpressão. Nulo numa emissão normal.
        /// A unicidade do índice filtra por este campo, e é ele que permite
        /// reimprimir quantas vezes for preciso sem duplicar a emissão original.
        /// </summary>
        public int? ReimpressaoDeJobId { get; set; }

        public int? SolicitadoPorUsuarioId { get; set; }
        public Usuario? SolicitadoPorUsuario { get; set; }

        public DateTime SolicitadoEm { get; set; } = DateTime.UtcNow;

        /// <summary>Quando o agente pegou o trabalho.</summary>
        public DateTime? IniciadoEm { get; set; }

        /// <summary>Quando saíram - impresso, ou falhado de vez.</summary>
        public DateTime? ConcluidoEm { get; set; }

        /// <summary>
        /// Quem confirmou a saída: <c>Tela</c> (o operador viu a etiqueta e
        /// confirmou) ou <c>Agente</c> (o agente recebeu o retorno da impressora).
        ///
        /// <c>Tela</c> é uma declaração do operador, não uma leitura da
        /// impressora: o sistema não tem como saber se o papel saiu. Deixar isso
        /// explícito no registro é o que impede que "eu imprimi" vire fato.
        /// </summary>
        [StringLength(20)]
        public string? Canal { get; set; }
    }
}

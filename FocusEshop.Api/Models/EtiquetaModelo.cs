using System.ComponentModel.DataAnnotations;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Modelo de etiqueta: a geometria física, em milímetros.
    ///
    /// Existe como entidade, e não como constante no código, por dois motivos.
    ///
    /// O primeiro é que <c>System.Drawing.Printing</c> não devolve o tamanho
    /// físico da etiqueta: ele devolve o papel que o driver da impressora
    ///.reporta, e uma impressora térmica com um rolo de 58 mm montado costuma
    /// reportar "A4". Quem manda na geometria é este registro, e é contra ele que
    /// o agente compara o que a impressora falou.
    ///
    /// O segundo é a conversão. Todo formato de saída - HTML para o navegador,
    /// ESC/POS para a térmica, ZPL para a de rede - trabalha em unidades
    /// diferentes (milímetros, pontos, colunas de caractere) e erra de formas
    /// diferentes. A conversão mora em um lugar só,
    /// <see cref="Services.Etiquetas.EtiquetaDimensao"/>, e este modelo guarda
    /// apenas o fato físico. Nenhum renderizador converte milímetro sozinho.
    ///
    /// Dimensões guardadas em milímetros, e não em pontos, por causa do DPI:
    /// a mesma etiqueta física é 640 pontos a 203 dpi e 1200 pontos a 300 dpi.
    /// Guardar em pontos faria a mesma etiqueta(designada para a térmica) ser
    /// reinterpretada como uma etiqueta quase três vezes maior na de mesa.
    /// </summary>
    public class EtiquetaModelo : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        /// <summary>Nome que o operador vê na tela para escolher o rolo.</summary>
        [Required]
        [StringLength(60)]
        public string Nome { get; set; } = string.Empty;

        /// <summary>
        /// <c>Expedicao</c> (destinatário, uma por pedido) ou <c>Produto</c>
        /// (código de barras, uma por item). O job guarda o mesmo valor e os
        /// dois precisam casar: pedir uma etiqueta de expedição em um modelo de
        /// produto produziria uma etiqueta sem o endereço.
        /// </summary>
        [Required]
        [StringLength(20)]
        public string Tipo { get; set; } = "Expedicao";

        public decimal LarguraMm { get; set; }
        public decimal AlturaMm { get; set; }

        public decimal MargemMm { get; set; } = 2m;

        /// <summary>Altura de uma linha de texto. Define quantas linhas cabem.</summary>
        public decimal AlturaLinhaMm { get; set; } = 4m;

        /// <summary>Corpo da fonte. Define quantos caracteres cabem por linha.</summary>
        public decimal TamanhoFonteMm { get; set; } = 2.5m;

        /// <summary>Resolução da impressora alvo. 203 é o padrão das térmicas.</summary>
        public int Dpi { get; set; } = 203;

        public bool Ativo { get; set; } = true;

        /// <summary>
        /// Modelo sugerido quando o chamador não escolhe. Não é aplicado
        /// automaticamente: a ausência de escolha é tratada como erro, para não
        /// sair etiqueta com a geometria de um rolo que ninguém pediu.
        /// </summary>
        public bool Padrao { get; set; }
    }
}

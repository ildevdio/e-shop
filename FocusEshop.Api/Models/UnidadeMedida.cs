using System.ComponentModel.DataAnnotations;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Unidade de medida do catálogo (kg, g, un, cx...). É global, como
    /// Setor: o cadastro fica em Cadastros e serve a todas as empresas.
    /// </summary>
    public class UnidadeMedida
    {
        [Key]
        public int Id { get; set; }

        /// <summary>Nome por extenso: "Quilograma".</summary>
        [Required]
        [StringLength(60)]
        public string Nome { get; set; } = string.Empty;

        /// <summary>Sigla exibida junto ao produto: "kg".</summary>
        [Required]
        [StringLength(10)]
        public string Sigla { get; set; } = string.Empty;

        public bool Ativo { get; set; } = true;

        public int Ordem { get; set; }
    }
}

using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace FocusEshop.Api.Models
{
    public class Marca : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        [Required]
        [StringLength(100)]
        public string Nome { get; set; } = string.Empty;

        [StringLength(500)]
        public string? ImagemUrl { get; set; }

        [JsonIgnore]
        public byte[]? ImagemBytes { get; set; }

        [StringLength(30)]
        public string? ImagemContentType { get; set; }

[StringLength(7)]
        public string? Cor { get; set; }

        [JsonIgnore]
        public ICollection<Produto> Produtos { get; set; } = new List<Produto>();
    }
}

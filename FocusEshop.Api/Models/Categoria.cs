using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace FocusEshop.Api.Models
{
    public class Categoria : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        [Required]
        [StringLength(100)]
        public string Nome { get; set; } = string.Empty;

        public int Ordem { get; set; }

        public int? DepartamentoId { get; set; }

        [ForeignKey(nameof(DepartamentoId))]
        public Departamento? Departamento { get; set; }

        public bool Ativo { get; set; } = true;

        [JsonIgnore]
        public ICollection<SubCategoria> SubCategorias { get; set; } = new List<SubCategoria>();
    }
}

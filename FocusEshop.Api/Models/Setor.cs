using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json;

namespace FocusEshop.Api.Models
{
    public class Setor
    {
        [Key]
        public int Id { get; set; }

        [Required]
        [StringLength(100)]
        public string Nome { get; set; } = string.Empty;

        [StringLength(500)]
        public string? Categorias { get; set; } // JSON with category names

        public ICollection<UsuarioSetor> UsuarioSetores { get; set; } = new List<UsuarioSetor>();
    }
}

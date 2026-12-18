using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Setor de usuários. Pertence a uma empresa (IEmpresa): o filtro global
    /// do AppDbContext garante que um tenant nunca enxergue setores de outro.
    /// </summary>
    public class Setor : IEmpresa
    {
        [Key]
        public int Id { get; set; }

        public int EmpresaId { get; set; }

        [Required]
        [StringLength(100)]
        public string Nome { get; set; } = string.Empty;

        [StringLength(500)]
        public string? Categorias { get; set; } // JSON with category names

        public ICollection<UsuarioSetor> UsuarioSetores { get; set; } = new List<UsuarioSetor>();
    }
}

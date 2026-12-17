using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace FocusEshop.Api.Models
{
    public class UsuarioSetor : IEmpresa
    {
        public int UsuarioId { get; set; }
        public Usuario? Usuario { get; set; }

        public int SetorId { get; set; }
        public Setor? Setor { get; set; }

        public int EmpresaId { get; set; } = 0;
    }
}

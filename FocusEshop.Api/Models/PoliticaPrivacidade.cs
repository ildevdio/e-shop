using System.ComponentModel.DataAnnotations;

using System.ComponentModel.DataAnnotations.Schema;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Aviso de privacidade da loja: o texto que o titular lê antes de aceitar
    /// e que o art. 9º exige que descreva finalidade, forma, duração,
    /// compartilhamento e contatos.
    ///
    /// Uma linha por filial (via <c>EmpresaId</c>). Filiais têm Responsibilities
    /// diferentes de Tratamento: a matriz vende para todo o grupo, uma filial de
    /// bairro pode ter contato e retenção próprios. Um texto único para o grupo
    /// obrigaria a filial a assumir o que a matriz faz, ou a matriz a esconder o
    /// que a filial faz.
    /// </summary>
    public class PoliticaPrivacidade : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        /// <summary>
        /// Identificador da versão, no formato definido pelo painel. Aparece em
        /// <see cref="Consentimento.VersaoPolitica"/>, e é por ele que se prova
        /// qual texto o titular aceitou.
        /// </summary>
        [Required]
        [StringLength(20)]
        public string Versao { get; set; } = "1.0";

        /// <summary>
        /// Corpo do aviso, em texto simples com marcação mínima. O limite é
        /// generoso de propósito: aviso de privacidade que não cabe em quatro
        /// linhas não informa nada, e o art. 9º pede declaração clara e
        /// completa.
        /// </summary>
        [Required]
        [Column(TypeName = "text")]
        public string Texto { get; set; } = string.Empty;

        [StringLength(150)]
        public string? ControladorNome { get; set; }

        /// <summary>
        /// Canal do titular (art. 9º, IV e art. 41). É o mesmo contato do
        /// encarregado quando existe um, e a política diz isso explicitamente.
        /// </summary>
        [StringLength(150)]
        public string? ControladorContato { get; set; }

        /// <summary>
        /// Encarregado pelo tratamento (art. 41). Nome é disclosure pública e o
        /// contato também, por isso vivem aqui e não em tabela separada.
        /// </summary>
        [StringLength(150)]
        public string? EncarregadoNome { get; set; }

        [StringLength(255)]
        public string? EncarregadoEmail { get; set; }

        [StringLength(20)]
        public string? EncarregadoTelefone { get; set; }

        public DateTime AtualizadoEm { get; set; } = DateTime.UtcNow;
    }
}
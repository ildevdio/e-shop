namespace FocusEshop.Api.Models
{
    public class FaixaFrete : IEmpresa
    {
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;
        public decimal AteKm { get; set; }

        /// <summary>Preço da rota somente-ida. É a base do cálculo.</summary>
        public decimal Valor { get; set; }

        /// <summary>
        /// Preço da rota ida-e-volta. Quando nulo, o preço do ida-e-volta é
        /// 2 × <see cref="Valor"/>. As faixas cadastradas antes desta coluna
        /// continuam válidas sem nenhuma alteração de dado.
        /// </summary>
        public decimal? ValorIdaVolta { get; set; }

        public int Ordem { get; set; }
    }
}

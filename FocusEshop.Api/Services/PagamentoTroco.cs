using System.Globalization;

namespace FocusEshop.Api.Services
{
    /// <summary>
    /// Resultado de uma tentativa de informar quanto o cliente entregou em
    /// dinheiro. Ou traz os valores já normalizados para gravar, ou traz a
    /// mensagem que impede a gravação.
    /// </summary>
    public sealed class ResultadoTroco
    {
        public bool Valido { get; init; }
        public string? Erro { get; init; }

        /// <summary>Valor entregue, já arredondado. Nulo quando não foi informado.</summary>
        public decimal? ValorRecebido { get; init; }

        /// <summary>Troco, sempre calculado aqui. Zero quando não há valor informado.</summary>
        public decimal Troco { get; init; }

        internal static ResultadoTroco NaoInformado() => new() { Valido = true };
    }

    /// <summary>
    /// Fonte única do cálculo e da validação do troco de pedidos pagos em
    /// dinheiro. Existe como classe estática porque não tem dependência nenhuma:
    /// é conta sobre dois números que já estão no pedido. O mesmo padrão de
    /// <see cref="TipoRota"/>, que também é cálculo puro sem DI.
    ///
    /// Nenhum outro lugar do projeto arredonda dinheiro - a coluna é numeric sem
    /// precisão, e o Postgres não arredonda. O arredondamento acontece aqui
    /// porque dinheiro em espécie tem centavos: se o valor informado chega com
    /// mais casas, o troco guardado sairia com casas a mais do que qualquer nota
    /// tem, e a conciliação da gaveta fecharia com um centavo que ninguém
    /// entregou. Arredondar aqui também garante que o número validado é
    /// exatamente o número gravado, que é o que o caixa confere.
    /// </summary>
    public static class PagamentoTroco
    {
        public const string FormaDinheiro = "Dinheiro";
        public const int CasasDecimais = 2;

        public static decimal Arredondar(decimal valor)
            => Math.Round(valor, CasasDecimais, MidpointRounding.AwayFromZero);

        /// <summary>
        /// Confere o valor informado e devolve o troco. Devolve <c>Erro</c>
        /// preenchido, e não uma exceção, porque todas as recusas aqui são
        /// entrada inválida do operador ou do cliente - que se responde com 400
        /// e mensagem, não com erro de servidor.
        /// </summary>
        public static ResultadoTroco Calcular(decimal? valorInformado, string? pagamento, decimal valorFinal)
        {
            // Não informado é o caso normal de um pedido em dinheiro sem troco:
            // o cliente paga o exato. Não há erro, e o troco é zero.
            if (!valorInformado.HasValue) return ResultadoTroco.NaoInformado();

            // Vem antes da validação do número de propósito. Se o pagamento não
            // for dinheiro, o campo não significa nada - recusar aqui explica o
            // motivo, enquanto recusar por "valor menor que o total" deixaria o
            // operador sem saber por que o que ele digitou foi ignorado.
            if (!string.Equals(pagamento, FormaDinheiro, StringComparison.OrdinalIgnoreCase))
            {
                return new ResultadoTroco
                {
                    Erro = $"Valor entregue só existe para pagamento em dinheiro. Este pedido está como \"{pagamento}\"."
                };
            }

            // O sinal é conferido no valor cru, antes do arredondamento. Um
            // "-0,001" é erro de digitação, e depois de arredondado viraria
            // "0,00" - o que jogaria o operador para a mensagem de "menor que o
            // total", que descreve um problema que ele não tem.
            if (valorInformado.Value < 0)
            {
                return new ResultadoTroco
                {
                    Erro = "O valor entregue não pode ser negativo."
                };
            }

            var recebido = Arredondar(valorInformado.Value);

            if (recebido < valorFinal)
            {
                var falta = Arredondar(valorFinal - recebido);
                return new ResultadoTroco
                {
                    Erro = $"O valor entregue ({Dinheiro(recebido)}) é menor que o total ({Dinheiro(valorFinal)}). Faltam {Dinheiro(falta)}."
                };
            }

            return new ResultadoTroco
            {
                Valido = true,
                ValorRecebido = recebido,
                Troco = Arredondar(recebido - valorFinal)
            };
        }

        /// <summary>
        /// Formata um valor em reais para as mensagens de recusa.
        ///
        /// Os dígitos saem da cultura-invariant, que existe em qualquer máquina
        /// e por isso não depende do que o servidor tem instalado - a mensagem
        /// precisa ser idêntica em todos os ambientes, porque é o texto que o
        /// operador lê no balcão e o suporte depois procura. A vírgula é posta
        /// à mão em seguida: a invariant usa ponto, e "R$ 13.80" num aviso de
        /// caixa parece erro de digitação para quem lê em português. Fica igual
        /// ao que o resto da API devolve com <c>{valor:F2}</c> no pt-BR do
        /// servidor, que é o mesmo formato que o operador já vê nos cupons.
        /// </summary>
        private static string Dinheiro(decimal valor)
            => "R$ " + Arredondar(valor).ToString("0.00", CultureInfo.InvariantCulture).Replace('.', ',');
    }
}

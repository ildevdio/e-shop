using Microsoft.AspNetCore.Mvc;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Leitura dos objetos anônimos que a API devolve.
    ///
    /// Existe porque vários controllers respondem com tipo anônimo — um resumo
    /// montado na mão, e não a entidade. Ler esse resumo pelo nome do campo é o
    /// que impede o teste de passar olhando a mesma coisa que a tela olha: se o
    /// servidor parar de mandar um campo, ou mandar com o nome trocado, o teste
    /// quebra. Usar a entidade diretamente não serviria para nada, porque a
    /// entidade não é o que foi serializado.
    ///
    /// Por que reflexão e não <c>dynamic</c>: <c>var resumo = (dynamic)algo</c>
    /// perde a anotação dinâmica — o <c>var</c> infere o tipo estático
    /// <c>object</c> — e o acesso seguinte falha com
    /// "'object' does not contain a definition for 'larguraMm'". Além disso,
    /// <c>dynamic</c> não erra na compilação quando o campo some: o erro só
    /// aparece em execução, que é exatamente o lugar onde a gente não quer
    /// descobrir. A reflexão erra logo, com o nome do campo na mensagem.
    /// </summary>
    internal static class Leitor
    {
        /// <summary>Corpo de uma resposta de controller, que é o objeto anônimo.</summary>
        public static object Corpo(IActionResult resultado)
            => ((ObjectResult)resultado).Value!;

        /// <summary>Um campo do corpo, sem tipar — para o valor ser comparado depois.</summary>
        public static object? Campo(IActionResult resultado, string nome)
            => Corpo(resultado).GetType().GetProperty(nome)?.GetValue(Corpo(resultado));

        /// <summary>
        /// O <c>situacao</c> que a API devolve junto da mensagem de erro.
        ///
        /// A tela precisa da mensagem original, para o operador, e do código, para
        /// a tela reagir ao caso. Um <c>alert</c> com a mensagem sozinha obriga
        /// quem opera a adivinhar o que fazer.
        /// </summary>
        public static string? Situacao(IActionResult resultado)
            => (string?)Campo(resultado, "situacao");

        /// <summary>Lê um campo já tipado. A linha onde a propriedade some quebra o teste.</summary>
        public static T Valor<T>(object o, string nome)
            => (T)o.GetType().GetProperty(nome)!.GetValue(o)!;

        /// <summary>Lista de objetos anônimos aninhados (itens, linhas, avisos).</summary>
        public static List<object> Lista(object o, string nome)
            => ((System.Collections.IEnumerable)Valor<object>(o, nome)).Cast<object>().ToList();

        public static List<object> Lista(IActionResult resultado, string nome)
            => Lista(Corpo(resultado), nome);
    }
}

namespace FocusEshop.Api.Services.Pagamentos
{
    /// <summary>
    /// O vocabulário do cartão: o que conta como cartão, como separar crédito
    /// de débito e o que cada resposta do provedor significa para nós.
    ///
    /// A forma de pagamento chega como texto livre e já chega errado no
    /// projeto: a vitrine manda "Cartão de Crédito", o seed de demonstração
    /// grava "Cartao" e o chatbot devolve "Cartão". Comparar com igualdade de
    /// string aqui seria escolher uma grafia e mentir sobre as outras, então a
    /// detecção normaliza antes de decidir. A normalização também serve para
    /// o filtro de cancelamento, que precisa achar esses pedidos em SQL.
    /// </summary>
    public static class PagamentoCartao
    {
        /// <summary>
        /// true para "Cartão de Crédito", "Cartão de Débito", "Cartao",
        /// "Cartão" e qualquer variação de acento/caixa que a vitrine ou o
        /// chatbot venha a mandar.
        /// </summary>
        public static bool EhCartao(string? forma)
        {
            var normalizada = Normalizar(forma);
            return normalizada.Contains("cartao");
        }

        /// <summary>"debito" quando a forma fala em débito, senão "credito".</summary>
        public static string Metodo(string? forma)
            => Normalizar(forma).Contains("debit") ? "debito" : "credito";

        /// <summary>
        /// O que o provedor respondeu, traduzido para o nosso status.
        ///
        /// Regra de ouro: o que não é conhecido vira <c>Pendente</c>, nunca
        /// <c>Aprovado</c>. Um status novo no provedor deve segurar a
        /// separação do pedido, não liberar.
        /// </summary>
        public static string ParaNossoStatus(string? statusProvedor) => statusProvedor?.Trim().ToLowerInvariant() switch
        {
            "approved" => Models.PagamentoTentativa.StatusAprovado,
            "rejected" => Models.PagamentoTentativa.StatusRecusado,
            "cancelled" => Models.PagamentoTentativa.StatusCancelado,
            "refunded" or "charged_back" => Models.PagamentoTentativa.StatusEstornado,
            // pending, in_process, in_mediation, authorized e o que mais
            // aparecer: dinheiro que ainda não é nosso.
            _ => Models.PagamentoTentativa.StatusPendente,
        };

        /// <summary>
        /// Traduz o código interno de recusa do provedor (ex.
        /// "cc_rejected_insufficient_funds") para algo que o cliente lê.
        /// Mantido curto e em português: é a única coisa da resposta que chega
        /// ao comprador.
        /// </summary>
        public static string? MotivoLegivel(string? statusDetail, string? mensagemProvedor)
        {
            var detalhe = statusDetail?.Trim().ToLowerInvariant();
            string? traducao = detalhe switch
            {
                "cc_rejected_insufficient_funds" => "Saldo insuficiente no cartão.",
                "cc_rejected_bad_filled_card_number" => "Número do cartão inválido.",
                "cc_rejected_bad_filled_other" => "Dados do cartão preenchidos incorretamente.",
                "cc_rejected_bad_filled_expiration_date" => "Validade do cartão inválida.",
                "cc_rejected_bad_filled_security_code" => "Código de segurança (CVV) inválido.",
                "cc_rejected_expired_card" => "Cartão vencido.",
                "cc_rejected_call_for_authorize" => "Emissor do cartão pediu autorização. Fale com o banco.",
                "cc_rejected_card_disabled" => "Cartão bloqueado.",
                "cc_rejected_high_risk" => "Pagamento recusado pelo antifraude do provedor.",
                "cc_rejected_duplicated_payment" => "Pagamento duplicado recusado pelo provedor.",
                _ => null,
            };

            if (traducao != null) return traducao;
            if (!string.IsNullOrWhiteSpace(mensagemProvedor)) return Truncar(mensagemProvedor, 400);
            if (!string.IsNullOrWhiteSpace(statusDetail)) return Truncar(statusDetail, 400);
            return null;
        }

        private static string Truncar(string texto, int tamanho)
            => texto.Length <= tamanho ? texto : texto[..tamanho];

        private static string Normalizar(string? texto)
        {
            if (string.IsNullOrWhiteSpace(texto)) return string.Empty;
            var semAcento = texto.Normalize(System.Text.NormalizationForm.FormD);
            var sb = new System.Text.StringBuilder(semAcento.Length);
            foreach (var c in semAcento)
                if (System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.NonSpacingMark)
                    sb.Append(c);
            return sb.ToString().ToLowerInvariant();
        }
    }
}

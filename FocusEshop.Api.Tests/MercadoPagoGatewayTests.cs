using System.Net;
using System.Text;
using FocusEshop.Api.Services.Pagamentos;
using Microsoft.Extensions.Logging.Abstractions;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// A camada HTTP do provedor: o que sai daqui para o Mercado Pago e o que
    /// a resposta dele significa.
    ///
    /// A rede é um handler que guarda a requisição inteira — método, caminho,
    /// cabeçalho e corpo — e devolve a resposta crua que um provedor devolveria.
    /// É o que permite provar as duas metades da promessa da ETAPA 10 sem
    /// credencial real: o token do cartão vai só na requisição (nunca para o
    /// banco, nunca para a resposta), e a recusa chega traduzida em algo que
    /// o cliente lê.
    ///
    /// O que <b>não</b> é coberto aqui: conversa de verdade com a API do
    /// provedor, que depende de credencial e fica para a bateria com a loja
    /// ligada (10.3).
    /// </summary>
    [Collection("ambiente-mp")]
    public class MercadoPagoGatewayTests : IDisposable
    {
        private readonly string? _tokenAnterior = Environment.GetEnvironmentVariable("MP_ACCESS_TOKEN");
        private readonly ProvedorFalso _provedor = new();
        private readonly ContextoTeste _ctx = new();
        private readonly MercadoPagoGateway _gateway;

        public MercadoPagoGatewayTests()
        {
            Environment.SetEnvironmentVariable("MP_ACCESS_TOKEN", "APP_USR-teste-123");
            _gateway = new MercadoPagoGateway(
                new FakeHttpClientFactory(_provedor), NullLogger<MercadoPagoGateway>.Instance, _ctx.Db, _ctx.Tenant);
        }

        public void Dispose()
        {
            _ctx.Dispose();
            Environment.SetEnvironmentVariable("MP_ACCESS_TOKEN", _tokenAnterior);
        }

        [Fact]
        public async Task Cobranca_envia_token_valor_e_referencia_para_o_provedor()
        {
            var resposta = await _gateway.CriarPagamentoAsync(new ComandoPagamento(
                PedidoId: 42,
                TentativaId: 7,
                Valor: 123.45m,
                Metodo: "credito",
                TokenCartao: "token-xyz",
                MetodoProvedor: "visa",
                NomePagador: "Maria da Silva",
                DocumentoPagador: "123.456.789-00",
                EmailPagador: null));

            Assert.True(resposta.Sucesso);

            var requisicao = _provedor.Requisicoes.Single();
            Assert.Equal(HttpMethod.Post, requisicao.Method);
            Assert.Equal("v1/payments", requisicao.RequestUri!.PathAndQuery.TrimStart('/'));
            Assert.Equal("Bearer", requisicao.Headers.Authorization!.Scheme);
            Assert.Equal("APP_USR-teste-123", requisicao.Headers.Authorization!.Parameter);
            Assert.Equal("pedido-42/tentativa-7",
                requisicao.Headers.GetValues("X-Idempotency-Key").Single());

            var corpo = _provedor.UltimoCorpo!;
            Assert.Contains("\"transaction_amount\":123.45", corpo);
            Assert.Contains("\"token\":\"token-xyz\"", corpo);
            Assert.Contains("\"external_reference\":\"pedido-42/tentativa-7\"", corpo);
            Assert.Contains("\"installments\":1", corpo);

            // CPF vira identificação na hora certa, e os dígitos são limpos.
            Assert.Contains("\"identification\":{\"type\":\"CPF\",\"number\":\"12345678900\"}", corpo);
            // Sem e-mail, não existe a chave - não um e-mail vazio.
            Assert.DoesNotContain("\"email\"", corpo);
        }

        [Fact]
        public async Task Cobranca_de_cnpj_manda_cnpj_e_nao_cpf()
        {
            await _gateway.CriarPagamentoAsync(new ComandoPagamento(
                42, 7, 10m, "credito", "token-xyz", null, "Loja LTDA", "12.345.678/0001-95", null));

            Assert.Contains("\"identification\":{\"type\":\"CNPJ\",\"number\":\"12345678000195\"}",
                _provedor.UltimoCorpo!);
        }

        [Fact]
        public async Task Resposta_aprovada_vem_com_o_id_que_vai_para_o_banco()
        {
            _provedor.Corpo = """{"id":987654,"status":"approved","status_detail":"accredited"}""";

            var resposta = await _gateway.CriarPagamentoAsync(Comando());

            Assert.True(resposta.Sucesso);
            Assert.Equal("987654", resposta.ExternoId);
            Assert.Equal("approved", resposta.StatusProvedor);
            Assert.Null(resposta.Motivo);
        }

        [Fact]
        public async Task Recusa_vem_traduzida_para_algo_que_o_cliente_le()
        {
            _provedor.Corpo =
                """{"id":987654,"status":"rejected","status_detail":"cc_rejected_insufficient_funds"}""";

            var resposta = await _gateway.CriarPagamentoAsync(Comando());

            Assert.True(resposta.Sucesso);
            Assert.Equal("rejected", resposta.StatusProvedor);
            Assert.Equal("Saldo insuficiente no cartão.", resposta.Motivo);
        }

        [Fact]
        public async Task Erro_de_requisicao_nao_e_tratado_como_recusa_de_cartao()
        {
            _provedor.Status = 400;
            _provedor.Corpo = """{"message":"invalid","cause":[{"description":"token inválido"}]}""";

            var resposta = await _gateway.CriarPagamentoAsync(Comando());

            // HTTP 400 é erro nosso ou do provedor; recusa de cartão vem 201
            // com status "rejected". Aqui não dá para afirmar que não cobrou.
            Assert.False(resposta.Sucesso);
            Assert.Equal("token inválido", resposta.Erro);
            Assert.Null(resposta.ExternoId);
            Assert.Null(resposta.StatusProvedor);
        }

        [Fact]
        public async Task Resposta_inacessivel_falha_sem_inventar_status()
        {
            _provedor.Status = 500;
            _provedor.Corpo = "não é json";

            var resposta = await _gateway.CriarPagamentoAsync(Comando());

            Assert.False(resposta.Sucesso);
            Assert.NotNull(resposta.Erro);
            Assert.Null(resposta.ExternoId);
        }

        [Fact]
        public async Task Consulta_vai_pelo_id_e_devolve_o_status_de_la()
        {
            _provedor.Corpo = """{"id":987654,"status":"in_process","status_detail":"pending_contingency"}""";

            var resposta = await _gateway.ConsultarPagamentoAsync("987654");

            Assert.NotNull(resposta);
            Assert.True(resposta!.Sucesso);
            Assert.Equal("in_process", resposta.StatusProvedor);
            Assert.Equal("GET", _provedor.Requisicoes.Single().Method.Method);
            Assert.Equal("v1/payments/987654", _provedor.Requisicoes.Single().RequestUri!.PathAndQuery.TrimStart('/'));
        }

        [Fact]
        public async Task Consulta_a_pagamento_inexistente_devolve_nulo()
        {
            _provedor.Status = 404;
            _provedor.Corpo = """{"message":"not found"}""";

            Assert.Null(await _gateway.ConsultarPagamentoAsync("0"));
        }

        [Fact]
        public async Task Sem_credencial_nada_e_enviado()
        {
            Environment.SetEnvironmentVariable("MP_ACCESS_TOKEN", null);
            var semCredencial = new MercadoPagoGateway(
                new FakeHttpClientFactory(_provedor), NullLogger<MercadoPagoGateway>.Instance, _ctx.Db, _ctx.Tenant);

            var resposta = await semCredencial.CriarPagamentoAsync(Comando());

            Assert.False(semCredencial.Configurado);
            Assert.False(resposta.Sucesso);
            Assert.NotNull(resposta.Erro);
            Assert.Empty(_provedor.Requisicoes);
        }

        [Fact]
        public async Task Sem_token_de_cartao_falha_antes_de_ligar()
        {
            var resposta = await _gateway.CriarPagamentoAsync(
                Comando() with { TokenCartao = "" });

            Assert.False(resposta.Sucesso);
            Assert.Empty(_provedor.Requisicoes);
        }

        private static ComandoPagamento Comando() => new(
            PedidoId: 42,
            TentativaId: 7,
            Valor: 123.45m,
            Metodo: "credito",
            TokenCartao: "token-xyz",
            MetodoProvedor: "visa",
            NomePagador: "Maria da Silva",
            DocumentoPagador: "123.456.789-00",
            EmailPagador: null);

        /// <summary>
        /// Guarda a requisição inteira e devolve a resposta montada pelo teste.
        /// Um único handler para todos os clients: nada aqui depende do nome
        /// do client registrado.
        /// </summary>
        private sealed class ProvedorFalso : HttpMessageHandler
        {
            public int Status { get; set; } = 201;

            public string Corpo { get; set; } =
                """{"id":987654,"status":"approved","status_detail":"accredited"}""";

            public List<HttpRequestMessage> Requisicoes { get; } = new();

            public string? UltimoCorpo { get; private set; }

            protected override async Task<HttpResponseMessage> SendAsync(
                HttpRequestMessage request, CancellationToken cancellationToken)
            {
                Requisicoes.Add(request);
                UltimoCorpo = request.Content == null
                    ? null
                    : await request.Content.ReadAsStringAsync(cancellationToken);

                return new HttpResponseMessage((HttpStatusCode)Status)
                {
                    Content = new StringContent(Corpo, Encoding.UTF8, "application/json"),
                };
            }
        }
    }
}

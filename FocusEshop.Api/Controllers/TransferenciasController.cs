using System.Security.Claims;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Controllers
{
    /// <summary>
    /// Transferência entre filiais: estoque (7.1) e pedido (7.2).
    ///
    /// Fica num controller próprio porque as duas operações acontecem entre
    /// filiais, e nenhuma das telas que já existia - catálogo, comercial,
    /// expedição - é o lugar natural para uma transferência que atravessa o
    /// tenant do operador.
    ///
    /// A autorização usa <c>[Authorize(Roles = ...)]</c>, a mesma forma de
    /// <c>EnqueteController</c> e de <c>CriarEmpresa</c>. Não há política nova
    /// porque não há onde pendurá-la: <c>Setor</c> é informativo e não é
    /// aplicado em nenhum lugar do backend.
    ///
    /// A regra que o token não cobre - o destino tem que ser filial do mesmo
    /// grupo - é do serviço, porque ela depende de <c>EmpresaMatrizId</c> e não
    /// de uma claim.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize(Roles = "AdminMaster,SuperAdmin")]
    public class TransferenciasController : ControllerBase
    {
        private readonly ITransferenciasService _transferencias;

        public TransferenciasController(ITransferenciasService transferencias)
        {
            _transferencias = transferencias;
        }

        /// <summary>
        /// Filiais para as quais a transferência é permitida: o próprio grupo,
        /// sem a filial em uso. A tela de estoque e a de pedido consomem esta
        /// mesma lista, então as duas nunca oferecem um destino que o servidor
        /// vá recusar.
        /// </summary>
        [HttpGet("filiais")]
        public async Task<IActionResult> Filiais()
        {
            try
            {
                return Ok(await _transferencias.GrupoAsync());
            }
            catch (RegraDeNegocioException erro)
            {
                return Responder(erro);
            }
        }

        /// <summary>
        /// Catálogo de uma filial irmã, para escolher a linha que corresponde ao
        /// produto que está saindo. O filtro global de Produto esconde o catálogo
        /// alheio, então esta é a única forma de a tela oferecer a escolha sem
        /// abrir o catálogo inteiro do sistema.
        /// </summary>
        [HttpGet("filiais/{filialId:int}/produtos")]
        public async Task<IActionResult> ProdutosDaFilial(int filialId, [FromQuery] string? busca)
        {
            try
            {
                return Ok(await _transferencias.ProdutosDaFilialAsync(filialId, busca));
            }
            catch (RegraDeNegocioException erro)
            {
                return Responder(erro);
            }
        }

        /// <summary>
        /// Estoque de uma filial para outra. Debita, credita e grava o histórico
        /// na mesma transação: ou as três acontecem, ou nenhuma.
        /// </summary>
        [HttpPost("estoque")]
        public async Task<IActionResult> TransferirEstoque([FromBody] TransferirEstoqueDto dto)
        {
            var ator = Ator();
            if (ator == null) return TokenSemUsuario();

            try
            {
                var resultado = await _transferencias.TransferirEstoqueAsync(
                    new RequisicaoTransferenciaEstoque(
                        dto.EmpresaDestinoId,
                        dto.ProdutoId,
                        dto.ProdutoDestinoId,
                        dto.Quantidade,
                        dto.Observacao),
                    ator);

                return Ok(resultado.Resumo);
            }
            catch (RegraDeNegocioException erro)
            {
                return Responder(erro);
            }
        }

        /// <summary>
        /// Pedido de uma filial para outra. Muda a responsabilidade e reescreve
        /// os vínculos para a filial de destino conseguir separar, conferir,
        /// imprimir e entregar o pedido sem sair do normal.
        /// </summary>
        [HttpPost("pedidos/{id:int}")]
        public async Task<IActionResult> TransferirPedido(int id, [FromBody] TransferirPedidoDto dto)
        {
            var ator = Ator();
            if (ator == null) return TokenSemUsuario();

            try
            {
                var resultado = await _transferencias.TransferirPedidoAsync(
                    id,
                    new RequisicaoTransferenciaPedido(
                        dto.EmpresaDestinoId,
                        dto.Motivo,
                        dto.ProdutosPorItem ?? new Dictionary<int, int>()),
                    ator);

                return Ok(resultado.Resumo);
            }
            catch (RegraDeNegocioException erro)
            {
                return Responder(erro);
            }
        }

        /// <summary>
        /// De onde o pedido veio e por quem foi transferido. Fica com o pedido
        /// para que a filial de destino não veja um pedido que apareceu do nada,
        /// e para que a de origem veja para onde ele foi.
        /// </summary>
        [HttpGet("pedidos/{id:int}/historico")]
        public async Task<IActionResult> HistoricoPedido(int id)
        {
            return Ok(await _transferencias.HistoricoPedidoAsync(id));
        }

        private IActionResult Responder(RegraDeNegocioException erro)
        {
            if (erro.StatusCode == 403) return StatusCode(403, new { message = erro.Message });
            if (erro.StatusCode == 404) return NotFound(new { message = erro.Message });
            return BadRequest(new { message = erro.Message });
        }

        /// <summary>
        /// Identidade de quem pediu. O nome vem do token quando ele existe e cai
        /// no cadastro quando não - o histórico precisa registrar um nome, e um
        /// nome em branco seria pior do que o do cadastro.
        /// </summary>
        private UsuarioAtor? Ator()
        {
            var raw = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst("sub")?.Value;

            if (!int.TryParse(raw, out var id)) return null;

            var nome = User.FindFirst(ClaimTypes.Name)?.Value
                ?? User.FindFirst("unique_name")?.Value
                ?? "";

            return new UsuarioAtor(id, nome, User.FindFirst(ClaimTypes.Role)?.Value ?? "");
        }

        private IActionResult TokenSemUsuario() =>
            Unauthorized(new { message = "Não foi possível identificar o usuário do token." });
    }
}
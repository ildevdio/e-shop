using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class ImpressaoEtiquetas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ModelosEtiqueta",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EmpresaId = table.Column<int>(type: "integer", nullable: false),
                    Nome = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                    Tipo = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    LarguraMm = table.Column<decimal>(type: "numeric", nullable: false),
                    AlturaMm = table.Column<decimal>(type: "numeric", nullable: false),
                    MargemMm = table.Column<decimal>(type: "numeric", nullable: false),
                    AlturaLinhaMm = table.Column<decimal>(type: "numeric", nullable: false),
                    TamanhoFonteMm = table.Column<decimal>(type: "numeric", nullable: false),
                    Dpi = table.Column<int>(type: "integer", nullable: false),
                    Ativo = table.Column<bool>(type: "boolean", nullable: false),
                    Padrao = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ModelosEtiqueta", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "TrabalhosImpressao",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EmpresaId = table.Column<int>(type: "integer", nullable: false),
                    Tipo = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    PedidoId = table.Column<int>(type: "integer", nullable: false),
                    ItemPedidoId = table.Column<int>(type: "integer", nullable: false),
                    EtiquetaModeloId = table.Column<int>(type: "integer", nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Tentativas = table.Column<int>(type: "integer", nullable: false),
                    Impressora = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    ErroMensagem = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    ReimpressaoMotivo = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    ReimpressaoDeJobId = table.Column<int>(type: "integer", nullable: true),
                    SolicitadoPorUsuarioId = table.Column<int>(type: "integer", nullable: true),
                    SolicitadoEm = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    IniciadoEm = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ConcluidoEm = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    Canal = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TrabalhosImpressao", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TrabalhosImpressao_ItensPedido_ItemPedidoId",
                        column: x => x.ItemPedidoId,
                        principalTable: "ItensPedido",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TrabalhosImpressao_ModelosEtiqueta_EtiquetaModeloId",
                        column: x => x.EtiquetaModeloId,
                        principalTable: "ModelosEtiqueta",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_TrabalhosImpressao_Pedidos_PedidoId",
                        column: x => x.PedidoId,
                        principalTable: "Pedidos",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TrabalhosImpressao_Usuarios_SolicitadoPorUsuarioId",
                        column: x => x.SolicitadoPorUsuarioId,
                        principalTable: "Usuarios",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.InsertData(
                table: "ModelosEtiqueta",
                columns: new[] { "Id", "AlturaLinhaMm", "AlturaMm", "Ativo", "Dpi", "EmpresaId", "LarguraMm", "MargemMm", "Nome", "Padrao", "TamanhoFonteMm", "Tipo" },
                values: new object[,]
                {
                    { 1, 5m, 297m, true, 203, 0, 210m, 5m, "Expedição A4", false, 3m, "Expedicao" },
                    { 2, 4m, 150m, true, 203, 0, 100m, 2m, "Expedição 100×150", true, 2.5m, "Expedicao" },
                    { 3, 3.5m, 40m, true, 203, 0, 80m, 2m, "Produto 80mm", true, 2.5m, "Produto" },
                    { 4, 3.2m, 40m, true, 203, 0, 58m, 1.5m, "Produto 58mm", false, 2m, "Produto" }
                });

            migrationBuilder.CreateIndex(
                name: "IX_ModelosEtiqueta_EmpresaId_Tipo_Padrao",
                table: "ModelosEtiqueta",
                columns: new[] { "EmpresaId", "Tipo", "Padrao" });

            migrationBuilder.CreateIndex(
                name: "IX_TrabalhosImpressao_EmpresaId_ItemPedidoId_EtiquetaModeloId",
                table: "TrabalhosImpressao",
                columns: new[] { "EmpresaId", "ItemPedidoId", "EtiquetaModeloId" },
                unique: true,
                filter: "\"ReimpressaoDeJobId\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_TrabalhosImpressao_EmpresaId_PedidoId",
                table: "TrabalhosImpressao",
                columns: new[] { "EmpresaId", "PedidoId" });

            migrationBuilder.CreateIndex(
                name: "IX_TrabalhosImpressao_EtiquetaModeloId",
                table: "TrabalhosImpressao",
                column: "EtiquetaModeloId");

            migrationBuilder.CreateIndex(
                name: "IX_TrabalhosImpressao_ItemPedidoId",
                table: "TrabalhosImpressao",
                column: "ItemPedidoId");

            migrationBuilder.CreateIndex(
                name: "IX_TrabalhosImpressao_PedidoId",
                table: "TrabalhosImpressao",
                column: "PedidoId");

            migrationBuilder.CreateIndex(
                name: "IX_TrabalhosImpressao_SolicitadoPorUsuarioId",
                table: "TrabalhosImpressao",
                column: "SolicitadoPorUsuarioId");

            migrationBuilder.CreateIndex(
                name: "IX_TrabalhosImpressao_Status",
                table: "TrabalhosImpressao",
                column: "Status");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "TrabalhosImpressao");

            migrationBuilder.DropTable(
                name: "ModelosEtiqueta");
        }
    }
}

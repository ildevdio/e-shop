using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class FreteIdaVoltaERegrasPromocao : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Aplicacao",
                table: "Promocoes",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "produto");

            migrationBuilder.AddColumn<string>(
                name: "TipoRota",
                table: "Pedidos",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Ida");

            migrationBuilder.AddColumn<decimal>(
                name: "ValorFrete",
                table: "Pedidos",
                type: "numeric",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "ValorIdaVolta",
                table: "FaixasFrete",
                type: "numeric",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "PromocoesRegra",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EmpresaId = table.Column<int>(type: "integer", nullable: false),
                    PromocaoId = table.Column<int>(type: "integer", nullable: false),
                    Tipo = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    Operador = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Valor = table.Column<decimal>(type: "numeric", nullable: false),
                    Ordem = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PromocoesRegra", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PromocoesRegra_Promocoes_PromocaoId",
                        column: x => x.PromocaoId,
                        principalTable: "Promocoes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PromocoesRegra_PromocaoId",
                table: "PromocoesRegra",
                column: "PromocaoId");

            // Cada promoção já cadastrada vira uma única regra "subtrai", que é
            // semanticamente idêntica aos campos Tipo/Valor que ela usava antes.
            // Sem este passo as promoções em produção ficariam sem regra e
            // parariam de aplicar desconto silenciosamente.
            migrationBuilder.Sql(@"
INSERT INTO ""PromocoesRegra"" (""EmpresaId"", ""PromocaoId"", ""Tipo"", ""Operador"", ""Valor"", ""Ordem"")
SELECT ""EmpresaId"",
       ""Id"",
       CASE WHEN ""Tipo"" = 'valor' THEN 'valor' ELSE 'percentual' END,
       'subtrai',
       ""Valor"",
       0
FROM ""Promocoes"";
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PromocoesRegra");

            migrationBuilder.DropColumn(
                name: "Aplicacao",
                table: "Promocoes");

            migrationBuilder.DropColumn(
                name: "TipoRota",
                table: "Pedidos");

            migrationBuilder.DropColumn(
                name: "ValorFrete",
                table: "Pedidos");

            migrationBuilder.DropColumn(
                name: "ValorIdaVolta",
                table: "FaixasFrete");
        }
    }
}

using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddPedidoEtiquetasFluxo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "ConferenciaAtiva",
                table: "Pedidos",
                type: "boolean",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "EmitirEtiquetas",
                table: "Pedidos",
                type: "boolean",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "SeparacaoAtiva",
                table: "Pedidos",
                type: "boolean",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ConferenciaAtiva",
                table: "Pedidos");

            migrationBuilder.DropColumn(
                name: "EmitirEtiquetas",
                table: "Pedidos");

            migrationBuilder.DropColumn(
                name: "SeparacaoAtiva",
                table: "Pedidos");
        }
    }
}

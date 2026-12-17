using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddSetoresModulosConfig : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Categorias",
                table: "Setores",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 1,
                column: "Categorias",
                value: "Vendas;Clientes;Pedidos");

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 2,
                column: "Categorias",
                value: "Expedição;Conferência");

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 3,
                column: "Categorias",
                value: "Roteirização;Entregas");

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 4,
                column: "Categorias",
                value: "Qualidade;Embarque");

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 5,
                column: "Categorias",
                value: "Fretes;Rastreamento");

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 6,
                column: "Categorias",
                value: "Fornecedores;Orçamentos");

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 7,
                column: "Categorias",
                value: "Prospecção;Negociação");

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 8,
                column: "Categorias",
                value: "Títulos;Parcela;Relatórios");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Categorias",
                table: "Setores");
        }
    }
}

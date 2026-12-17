using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddModulosEmpresa : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "ModuloBancoExternoAtivo",
                table: "ConfiguracoesSistema",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "ModuloFinanceiroAtivo",
                table: "ConfiguracoesSistema",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "ModuloIfoodAtivo",
                table: "ConfiguracoesSistema",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "ModuloMercadoPagoAtivo",
                table: "ConfiguracoesSistema",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "ModuloWhatsappAtivo",
                table: "ConfiguracoesSistema",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.UpdateData(
                table: "ConfiguracoesSistema",
                keyColumn: "Id",
                keyValue: 1,
                columns: new[] { "ModuloBancoExternoAtivo", "ModuloFinanceiroAtivo", "ModuloIfoodAtivo", "ModuloMercadoPagoAtivo", "ModuloWhatsappAtivo" },
                values: new object[] { false, false, false, false, false });

            migrationBuilder.UpdateData(
                table: "ConfiguracoesSistema",
                keyColumn: "Id",
                keyValue: 2,
                columns: new[] { "ModuloBancoExternoAtivo", "ModuloFinanceiroAtivo", "ModuloIfoodAtivo", "ModuloMercadoPagoAtivo", "ModuloWhatsappAtivo" },
                values: new object[] { false, false, false, false, false });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ModuloBancoExternoAtivo",
                table: "ConfiguracoesSistema");

            migrationBuilder.DropColumn(
                name: "ModuloFinanceiroAtivo",
                table: "ConfiguracoesSistema");

            migrationBuilder.DropColumn(
                name: "ModuloIfoodAtivo",
                table: "ConfiguracoesSistema");

            migrationBuilder.DropColumn(
                name: "ModuloMercadoPagoAtivo",
                table: "ConfiguracoesSistema");

            migrationBuilder.DropColumn(
                name: "ModuloWhatsappAtivo",
                table: "ConfiguracoesSistema");
        }
    }
}

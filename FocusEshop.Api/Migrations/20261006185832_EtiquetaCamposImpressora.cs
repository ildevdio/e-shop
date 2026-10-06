using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class EtiquetaCamposImpressora : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "EtiquetaExpedicaoCampos",
                table: "ConfiguracoesSistema",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EtiquetaProdutoCampos",
                table: "ConfiguracoesSistema",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ImpressaoFormatoPadrao",
                table: "ConfiguracoesSistema",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ImpressoraExpedicao",
                table: "ConfiguracoesSistema",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ImpressoraProduto",
                table: "ConfiguracoesSistema",
                type: "text",
                nullable: true);

            migrationBuilder.UpdateData(
                table: "ConfiguracoesSistema",
                keyColumn: "Id",
                keyValue: 1,
                columns: new[] { "EtiquetaExpedicaoCampos", "EtiquetaProdutoCampos", "ImpressaoFormatoPadrao", "ImpressoraExpedicao", "ImpressoraProduto" },
                values: new object[] { null, null, "html", null, null });

            migrationBuilder.UpdateData(
                table: "ConfiguracoesSistema",
                keyColumn: "Id",
                keyValue: 2,
                columns: new[] { "EtiquetaExpedicaoCampos", "EtiquetaProdutoCampos", "ImpressaoFormatoPadrao", "ImpressoraExpedicao", "ImpressoraProduto" },
                values: new object[] { null, null, "html", null, null });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "EtiquetaExpedicaoCampos",
                table: "ConfiguracoesSistema");

            migrationBuilder.DropColumn(
                name: "EtiquetaProdutoCampos",
                table: "ConfiguracoesSistema");

            migrationBuilder.DropColumn(
                name: "ImpressaoFormatoPadrao",
                table: "ConfiguracoesSistema");

            migrationBuilder.DropColumn(
                name: "ImpressoraExpedicao",
                table: "ConfiguracoesSistema");

            migrationBuilder.DropColumn(
                name: "ImpressoraProduto",
                table: "ConfiguracoesSistema");
        }
    }
}

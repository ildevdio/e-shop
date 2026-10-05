using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddEmpresaIdToJoinEntities : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "EmpresaId",
                table: "UsuarioSetores",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "EmpresaId",
                table: "EntregasPedidos",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            // EntregasPedidos.EmpresaId deve ser igual ao da Entrega relacionada
            // para que o query filter funcione corretamente.
            migrationBuilder.Sql(@"
                UPDATE ""EntregasPedidos"" ep
                SET ""EmpresaId"" = e.""EmpresaId""
                FROM ""Entregas"" e
                WHERE ep.""EntregaId"" = e.""Id"";
            ");

            // UsuarioSetores.EmpresaId deve ser igual ao do Usuario relacionado.
            migrationBuilder.Sql(@"
                UPDATE ""UsuarioSetores"" us
                SET ""EmpresaId"" = u.""EmpresaId""
                FROM ""Usuarios"" u
                WHERE us.""UsuarioId"" = u.""Id"";
            ");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "EmpresaId",
                table: "UsuarioSetores");

            migrationBuilder.DropColumn(
                name: "EmpresaId",
                table: "EntregasPedidos");
        }
    }
}

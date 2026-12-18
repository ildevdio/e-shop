using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class EscopoSetorPorEmpresa : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "EmpresaId",
                table: "Setores",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 1,
                column: "EmpresaId",
                value: 1);

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 2,
                column: "EmpresaId",
                value: 1);

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 3,
                column: "EmpresaId",
                value: 1);

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 4,
                column: "EmpresaId",
                value: 1);

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 5,
                column: "EmpresaId",
                value: 1);

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 6,
                column: "EmpresaId",
                value: 1);

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 7,
                column: "EmpresaId",
                value: 1);

            migrationBuilder.UpdateData(
                table: "Setores",
                keyColumn: "Id",
                keyValue: 8,
                column: "EmpresaId",
                value: 1);

            // Reconciliação: até aqui os setores eram globais. Para ninguém
            // perder o vínculo usuário↔setor quando o filtro por empresa
            // entrar, duplica cada setor nas empresas que o referenciavam e
            // reaponta os vínculos para a cópia da empresa do usuário.
            migrationBuilder.Sql(@"
INSERT INTO ""Setores"" (""Nome"", ""Categorias"", ""EmpresaId"")
SELECT DISTINCT s.""Nome"", s.""Categorias"", u.""EmpresaId""
FROM ""UsuarioSetores"" us
JOIN ""Usuarios"" u ON u.""Id"" = us.""UsuarioId""
JOIN ""Setores"" s ON s.""Id"" = us.""SetorId""
WHERE u.""EmpresaId"" <> s.""EmpresaId""
  AND NOT EXISTS (
    SELECT 1 FROM ""Setores"" x
    WHERE x.""EmpresaId"" = u.""EmpresaId"" AND x.""Nome"" = s.""Nome""
  );

UPDATE ""UsuarioSetores"" us
SET ""SetorId"" = destino.""Id""
FROM ""Usuarios"" u, ""Setores"" origem, ""Setores"" destino
WHERE u.""Id"" = us.""UsuarioId""
  AND origem.""Id"" = us.""SetorId""
  AND destino.""EmpresaId"" = u.""EmpresaId""
  AND destino.""Nome"" = origem.""Nome""
  AND origem.""EmpresaId"" <> u.""EmpresaId"";

-- Os setores semeados usam Ids explícitos, que não avançam a sequence:
-- sem isto, o próximo INSERT colidiria com o Id 1.
SELECT setval(pg_get_serial_sequence('""Setores""', 'Id'), GREATEST((SELECT COALESCE(MAX(""Id""), 0) FROM ""Setores""), 1));
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "EmpresaId",
                table: "Setores");
        }
    }
}

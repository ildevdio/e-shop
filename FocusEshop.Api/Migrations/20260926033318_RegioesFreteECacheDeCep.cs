using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class RegioesFreteECacheDeCep : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CepsGeocodificados",
                columns: table => new
                {
                    Cep = table.Column<string>(type: "text", nullable: false),
                    Latitude = table.Column<double>(type: "double precision", nullable: true),
                    Longitude = table.Column<double>(type: "double precision", nullable: true),
                    Uf = table.Column<string>(type: "text", nullable: true),
                    CodigoIbge = table.Column<string>(type: "text", nullable: true),
                    Origem = table.Column<string>(type: "text", nullable: true),
                    NaoEncontrado = table.Column<bool>(type: "boolean", nullable: false),
                    ConsultadoEm = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CepsGeocodificados", x => x.Cep);
                });

            migrationBuilder.CreateTable(
                name: "RegioesFrete",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EmpresaId = table.Column<int>(type: "integer", nullable: false),
                    Uf = table.Column<string>(type: "text", nullable: false),
                    Valor = table.Column<decimal>(type: "numeric", nullable: false),
                    ValorIdaVolta = table.Column<decimal>(type: "numeric", nullable: true),
                    Ordem = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RegioesFrete", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_RegioesFrete_EmpresaId_Uf",
                table: "RegioesFrete",
                columns: new[] { "EmpresaId", "Uf" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CepsGeocodificados");

            migrationBuilder.DropTable(
                name: "RegioesFrete");
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class RemovePoliticaPrivacidadeTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PoliticasPrivacidade");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PoliticasPrivacidade",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    AtualizadoEm = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ControladorContato = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    ControladorNome = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    EmpresaId = table.Column<int>(type: "integer", nullable: false),
                    EncarregadoEmail = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    EncarregadoNome = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    EncarregadoTelefone = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    Texto = table.Column<string>(type: "text", nullable: false),
                    Versao = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PoliticasPrivacidade", x => x.Id);
                });
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class LgpdPrivacidade : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Consentimentos",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EmpresaId = table.Column<int>(type: "integer", nullable: false),
                    ClienteId = table.Column<int>(type: "integer", nullable: true),
                    PedidoId = table.Column<int>(type: "integer", nullable: true),
                    CpfCnpj = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    Finalidade = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                    BaseLegal = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    VersaoPolitica = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Origem = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Aceito = table.Column<bool>(type: "boolean", nullable: false),
                    AceitoEm = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    RevogadoEm = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    IpAddress = table.Column<string>(type: "character varying(45)", maxLength: 45, nullable: true),
                    UserAgent = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Consentimentos", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Consentimentos_Clientes_ClienteId",
                        column: x => x.ClienteId,
                        principalTable: "Clientes",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_Consentimentos_Pedidos_PedidoId",
                        column: x => x.PedidoId,
                        principalTable: "Pedidos",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "PoliticasPrivacidade",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EmpresaId = table.Column<int>(type: "integer", nullable: false),
                    Versao = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Texto = table.Column<string>(type: "text", nullable: false),
                    ControladorNome = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    ControladorContato = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    EncarregadoNome = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    EncarregadoEmail = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    EncarregadoTelefone = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    AtualizadoEm = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PoliticasPrivacidade", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SolicitacoesTitular",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EmpresaId = table.Column<int>(type: "integer", nullable: false),
                    ClienteId = table.Column<int>(type: "integer", nullable: false),
                    Tipo = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Situacao = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Descricao = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    Resposta = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    Origem = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    IpAddress = table.Column<string>(type: "character varying(45)", maxLength: 45, nullable: true),
                    AbertaEm = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    PrazoEm = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    AtendidaEm = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    AtendidaPorUsuarioId = table.Column<int>(type: "integer", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SolicitacoesTitular", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SolicitacoesTitular_Clientes_ClienteId",
                        column: x => x.ClienteId,
                        principalTable: "Clientes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SolicitacoesTitular_Usuarios_AtendidaPorUsuarioId",
                        column: x => x.AtendidaPorUsuarioId,
                        principalTable: "Usuarios",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateIndex(
                name: "IX_Consentimentos_ClienteId",
                table: "Consentimentos",
                column: "ClienteId");

            migrationBuilder.CreateIndex(
                name: "IX_Consentimentos_PedidoId",
                table: "Consentimentos",
                column: "PedidoId");

            migrationBuilder.CreateIndex(
                name: "IX_SolicitacoesTitular_AtendidaPorUsuarioId",
                table: "SolicitacoesTitular",
                column: "AtendidaPorUsuarioId");

            migrationBuilder.CreateIndex(
                name: "IX_SolicitacoesTitular_ClienteId",
                table: "SolicitacoesTitular",
                column: "ClienteId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Consentimentos");

            migrationBuilder.DropTable(
                name: "PoliticasPrivacidade");

            migrationBuilder.DropTable(
                name: "SolicitacoesTitular");
        }
    }
}

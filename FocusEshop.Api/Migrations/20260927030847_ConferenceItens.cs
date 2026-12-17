using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class ConferenceItens : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ConferidoEm",
                table: "Pedidos",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ConferidoPorUsuarioId",
                table: "Pedidos",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CodigoBarras",
                table: "ItensPedido",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "Conferido",
                table: "ItensPedido",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "ConferidoPorUsuarioId",
                table: "ItensPedido",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Pedidos_ConferidoPorUsuarioId",
                table: "Pedidos",
                column: "ConferidoPorUsuarioId");

            migrationBuilder.CreateIndex(
                name: "IX_ItensPedido_ConferidoPorUsuarioId",
                table: "ItensPedido",
                column: "ConferidoPorUsuarioId");

            migrationBuilder.AddForeignKey(
                name: "FK_ItensPedido_Usuarios_ConferidoPorUsuarioId",
                table: "ItensPedido",
                column: "ConferidoPorUsuarioId",
                principalTable: "Usuarios",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Pedidos_Usuarios_ConferidoPorUsuarioId",
                table: "Pedidos",
                column: "ConferidoPorUsuarioId",
                principalTable: "Usuarios",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_ItensPedido_Usuarios_ConferidoPorUsuarioId",
                table: "ItensPedido");

            migrationBuilder.DropForeignKey(
                name: "FK_Pedidos_Usuarios_ConferidoPorUsuarioId",
                table: "Pedidos");

            migrationBuilder.DropIndex(
                name: "IX_Pedidos_ConferidoPorUsuarioId",
                table: "Pedidos");

            migrationBuilder.DropIndex(
                name: "IX_ItensPedido_ConferidoPorUsuarioId",
                table: "ItensPedido");

            migrationBuilder.DropColumn(
                name: "ConferidoEm",
                table: "Pedidos");

            migrationBuilder.DropColumn(
                name: "ConferidoPorUsuarioId",
                table: "Pedidos");

            migrationBuilder.DropColumn(
                name: "CodigoBarras",
                table: "ItensPedido");

            migrationBuilder.DropColumn(
                name: "Conferido",
                table: "ItensPedido");

            migrationBuilder.DropColumn(
                name: "ConferidoPorUsuarioId",
                table: "ItensPedido");
        }
    }
}

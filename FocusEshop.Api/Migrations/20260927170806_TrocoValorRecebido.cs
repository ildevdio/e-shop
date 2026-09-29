using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class TrocoValorRecebido : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "PagamentoRecebidoEm",
                table: "Pedidos",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "PagamentoRecebidoPorUsuarioId",
                table: "Pedidos",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "Troco",
                table: "Pedidos",
                type: "numeric",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "ValorRecebido",
                table: "Pedidos",
                type: "numeric",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Pedidos_PagamentoRecebidoPorUsuarioId",
                table: "Pedidos",
                column: "PagamentoRecebidoPorUsuarioId");

            migrationBuilder.AddForeignKey(
                name: "FK_Pedidos_Usuarios_PagamentoRecebidoPorUsuarioId",
                table: "Pedidos",
                column: "PagamentoRecebidoPorUsuarioId",
                principalTable: "Usuarios",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Pedidos_Usuarios_PagamentoRecebidoPorUsuarioId",
                table: "Pedidos");

            migrationBuilder.DropIndex(
                name: "IX_Pedidos_PagamentoRecebidoPorUsuarioId",
                table: "Pedidos");

            migrationBuilder.DropColumn(
                name: "PagamentoRecebidoEm",
                table: "Pedidos");

            migrationBuilder.DropColumn(
                name: "PagamentoRecebidoPorUsuarioId",
                table: "Pedidos");

            migrationBuilder.DropColumn(
                name: "Troco",
                table: "Pedidos");

            migrationBuilder.DropColumn(
                name: "ValorRecebido",
                table: "Pedidos");
        }
    }
}

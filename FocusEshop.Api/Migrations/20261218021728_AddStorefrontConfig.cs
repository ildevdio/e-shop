using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FocusEshop.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddStorefrontConfig : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "StorefrontDraftJson",
                table: "ConfiguracoesSistema",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "StorefrontPublishedJson",
                table: "ConfiguracoesSistema",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "StorefrontSchemaVersion",
                table: "ConfiguracoesSistema",
                type: "integer",
                nullable: false,
                defaultValue: 1);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "StorefrontDraftJson",
                table: "ConfiguracoesSistema");

            migrationBuilder.DropColumn(
                name: "StorefrontPublishedJson",
                table: "ConfiguracoesSistema");

            migrationBuilder.DropColumn(
                name: "StorefrontSchemaVersion",
                table: "ConfiguracoesSistema");
        }
    }
}

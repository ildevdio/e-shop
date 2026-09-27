using Microsoft.EntityFrameworkCore;
using System.Net;
using System.Text.Json;

namespace FocusEshop.Api.Middlewares
{
    public class ExceptionMiddleware
    {
        private readonly RequestDelegate _next;
        private readonly ILogger<ExceptionMiddleware> _logger;
        private readonly IWebHostEnvironment _env;

        public ExceptionMiddleware(RequestDelegate next, ILogger<ExceptionMiddleware> logger, IWebHostEnvironment env)
        {
            _next = next;
            _logger = logger;
            _env = env;
        }

        public async Task InvokeAsync(HttpContext httpContext)
        {
            try
            {
                await _next(httpContext);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Ocorreu uma exceção não tratada no pipeline.");
                await HandleExceptionAsync(httpContext, ex);
            }
        }

        private Task HandleExceptionAsync(HttpContext context, Exception exception)
        {
            // Conflito de concorrência é erro do cliente, não do servidor. Duas
            // pessoas concluindo a conferência do mesmo pedido é rotina de balcão:
            // a segunda tem que receber 409 e recarregar, e não um 500 que a tela
            // mostraria como "erro do sistema". Tratar aqui cobre todos os
            // endpoints que tocam Pedido, sem try/catch repetido em cada um.
            if (exception is DbUpdateConcurrencyException)
            {
                _logger.LogWarning("Conflito de concorrência em {Path}.", context.Request.Path);

                context.Response.ContentType = "application/json";
                context.Response.StatusCode = (int)HttpStatusCode.Conflict;

                return context.Response.WriteAsync(JsonSerializer.Serialize(new
                {
                    statusCode = (int)HttpStatusCode.Conflict,
                    message = "Outro usuário alterou este registro agora. Recarregue e tente de novo."
                }));
            }

            context.Response.ContentType = "application/json";
            context.Response.StatusCode = (int)HttpStatusCode.InternalServerError;

            var includeDetails = _env.IsDevelopment();

            object response = includeDetails
                ? new
                {
                    StatusCode = context.Response.StatusCode,
                    Message = "Ocorreu um erro interno no servidor.",
                    Detailed = exception.Message
                }
                : (object)new
                {
                    StatusCode = context.Response.StatusCode,
                    Message = "Ocorreu um erro interno no servidor."
                };

            var json = JsonSerializer.Serialize(response);
            return context.Response.WriteAsync(json);
        }
    }
}

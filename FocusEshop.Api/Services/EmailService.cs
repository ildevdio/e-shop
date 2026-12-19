using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;
using FocusEshop.Api.Data;
using FocusEshop.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Services
{
    public class EmailService
    {
        private readonly AppDbContext _context;
        private readonly ILogger<EmailService> _logger;

        public EmailService(AppDbContext context, ILogger<EmailService> logger)
        {
            _context = context;
            _logger = logger;
        }

        public async Task<bool> EnviarEmailAsync(string destinatario, string assunto, string htmlBody)
        {
            try
            {
                var config = await _context.ConfiguracoesSistema.FirstOrDefaultAsync();
                if (config == null || !config.EmailNotificacoesAtivo || string.IsNullOrEmpty(config.SmtpHost))
                {
                    _logger.LogWarning("E-mail não configurado ou desativado.");
                    return false;
                }

                var email = new MimeMessage();
                email.From.Add(new MailboxAddress(
                    config.SmtpNomeRemetente ?? config.NomeEmpresa,
                    config.SmtpEmailRemetente ?? config.SmtpUsuario));
                email.To.Add(MailboxAddress.Parse(destinatario));
                email.Subject = assunto;

                var bodyBuilder = new BodyBuilder { HtmlBody = htmlBody };
                email.Body = bodyBuilder.ToMessageBody();

                using var smtp = new SmtpClient();
                await smtp.ConnectAsync(
                    config.SmtpHost,
                    config.SmtpPort ?? 587,
                    OpcoesSeguranca(config.SmtpPort ?? 587, config.SmtpUsarSsl));
                await smtp.AuthenticateAsync(config.SmtpUsuario, config.SmtpSenha);
                await smtp.SendAsync(email);
                await smtp.DisconnectAsync(true);

                _logger.LogInformation("E-mail enviado para {Destinatario}: {Assunto}", destinatario, assunto);
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Erro ao enviar e-mail para {Destinatario}", destinatario);
                return false;
            }
        }

        /// <summary>
        /// Porta 465 é TLS direto; nas demais o STARTTLS é negociado quando a
        /// loja marcou SSL. Tratar 465 como STARTTLS simplesmente não conecta.
        /// </summary>
        private static SecureSocketOptions OpcoesSeguranca(int porta, bool usarSsl) =>
            porta == 465
                ? SecureSocketOptions.SslOnConnect
                : usarSsl ? SecureSocketOptions.StartTls : SecureSocketOptions.None;

        /// <summary>
        /// Envia um e-mail de teste com as credenciais do formulário, antes de
        /// salvar. Não exige que as notificações estejam ativas: o objetivo é
        /// justamente validar a configuração. Devolve o motivo da falha para a
        /// tela mostrar o que corrigir (senha, porta, SSL...).
        /// </summary>
        public async Task<(bool Ok, string? Mensagem)> TestarSmtpAsync(
            string host,
            int porta,
            string usuario,
            string senha,
            bool usarSsl,
            string remetenteNome,
            string remetenteEmail,
            string destinatario)
        {
            try
            {
                var email = new MimeMessage();
                email.From.Add(new MailboxAddress(remetenteNome, remetenteEmail));
                email.To.Add(MailboxAddress.Parse(destinatario));
                email.Subject = "Teste de envio — Focus E-shop";
                email.Body = new BodyBuilder
                {
                    HtmlBody = "<p>Este é um e-mail de teste.</p><p>Se você recebeu esta mensagem, a configuração de SMTP da sua loja está funcionando.</p>",
                }.ToMessageBody();

                using var smtp = new SmtpClient { Timeout = 20_000 };
                await smtp.ConnectAsync(host, porta, OpcoesSeguranca(porta, usarSsl));
                await smtp.AuthenticateAsync(usuario, senha);
                await smtp.SendAsync(email);
                await smtp.DisconnectAsync(true);

                return (true, null);
            }
            catch (AuthenticationException)
            {
                return (false, "O servidor recusou o usuário ou a senha. No Gmail, a senha normal não funciona: use uma senha de app.");
            }
            catch (SslHandshakeException)
            {
                return (false, "O servidor não aceitou a conexão segura. Confira a porta (587 com STARTTLS, 465 com SSL direto) e a opção SSL.");
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Falha ao testar SMTP em {Host}:{Porta}", host, porta);
                return (false, $"Não foi possível enviar: {ex.Message}");
            }
        }

        // Cor do cabeçalho dos e-mails: respeita a cor da loja e cai no Roxo Focus (#5500B2) como padrão V3.
        private static string CorMarcaEmail(ConfiguracaoSistema? config) =>
            string.IsNullOrWhiteSpace(config?.CorPrincipal) ? "#5500B2" : config.CorPrincipal;

        public async Task NotificarPedidoConfirmadoAsync(Pedido pedido)
        {
            if (pedido.Cliente == null) return;
            var destinatario = pedido.Cliente.Email;
            if (string.IsNullOrEmpty(destinatario)) return;

            var config = await _context.ConfiguracoesSistema.FirstOrDefaultAsync();
            var empresa = config?.NomeEmpresa ?? "Empresa";
            var corMarca = CorMarcaEmail(config);

            var html = $"""
            <!DOCTYPE html>
            <html>
            <head><meta charset="utf-8"></head>
            <body style="font-family: 'Montserrat', Arial, sans-serif; background: #ffffff; padding: 20px;">
              <div style="max-width: 600px; margin: 0 auto; background: #fff; border: 1px solid #e4e4e7; border-radius: 12px; overflow: hidden;">
                <div style="background: {corMarca}; color: #fff; padding: 24px; text-align: center;">
                  <h1 style="margin: 0; font-family: 'Playfair Display', Georgia, serif; font-size: 22px;">{empresa}</h1>
                </div>
                <div style="padding: 32px;">
                  <h2 style="color: #16a34a; margin-top: 0;">Pedido Confirmado ✓</h2>
                  <p>Olá <strong>{pedido.Cliente.RazaoSocialNome}</strong>,</p>
                  <p>Seu pedido <strong>#{pedido.Id}</strong> foi confirmado com sucesso!</p>
                  <div style="background: #f0fdf4; border-left: 4px solid #16a34a; padding: 16px; margin: 20px 0; border-radius: 4px;">
                    <p style="margin: 0;"><strong>Valor Total:</strong> R$ {pedido.ValorTotal:N2}</p>
                    <p style="margin: 8px 0 0 0;"><strong>Status:</strong> {pedido.Status}</p>
                  </div>
                  <p style="color: #666; font-size: 14px;">Acompanhe seu pedido pelo nosso site.</p>
                </div>
                <div style="background: #f9f9f9; padding: 16px; text-align: center; color: #999; font-size: 12px;">
                  {empresa} — Este é um e-mail automático.
                </div>
              </div>
            </body>
            </html>
            """;

            await EnviarEmailAsync(destinatario, $"Pedido #{pedido.Id} Confirmado — {empresa}", html);
        }

        public async Task NotificarPedidoLiberadoAsync(Pedido pedido)
        {
            if (pedido.Cliente == null) return;
            var destinatario = pedido.Cliente.Email;
            if (string.IsNullOrEmpty(destinatario)) return;

            var config = await _context.ConfiguracoesSistema.FirstOrDefaultAsync();
            var empresa = config?.NomeEmpresa ?? "Empresa";
            var corMarca = CorMarcaEmail(config);

            var html = $"""
            <!DOCTYPE html>
            <html>
            <head><meta charset="utf-8"></head>
            <body style="font-family: 'Montserrat', Arial, sans-serif; background: #ffffff; padding: 20px;">
              <div style="max-width: 600px; margin: 0 auto; background: #fff; border: 1px solid #e4e4e7; border-radius: 12px; overflow: hidden;">
                <div style="background: {corMarca}; color: #fff; padding: 24px; text-align: center;">
                  <h1 style="margin: 0; font-family: 'Playfair Display', Georgia, serif; font-size: 22px;">{empresa}</h1>
                </div>
                <div style="padding: 32px;">
                  <h2 style="color: #2563eb; margin-top: 0;">Pedido Liberado 📦</h2>
                  <p>Olá <strong>{pedido.Cliente.RazaoSocialNome}</strong>,</p>
                  <p>Seu pedido <strong>#{pedido.Id}</strong> foi liberado e está sendo preparado!</p>
                  <div style="background: #eff6ff; border-left: 4px solid #2563eb; padding: 16px; margin: 20px 0; border-radius: 4px;">
                    <p style="margin: 0;"><strong>Valor Total:</strong> R$ {pedido.ValorTotal:N2}</p>
                    <p style="margin: 8px 0 0 0;"><strong>Status:</strong> {pedido.Status}</p>
                  </div>
                </div>
                <div style="background: #f9f9f9; padding: 16px; text-align: center; color: #999; font-size: 12px;">
                  {empresa} — Este é um e-mail automático.
                </div>
              </div>
            </body>
            </html>
            """;

            await EnviarEmailAsync(destinatario, $"Pedido #{pedido.Id} Liberado — {empresa}", html);
        }

        public async Task NotificarSaiuParaEntregaAsync(Pedido pedido)
        {
            if (pedido.Cliente == null) return;
            var destinatario = pedido.Cliente.Email;
            if (string.IsNullOrEmpty(destinatario)) return;

            var config = await _context.ConfiguracoesSistema.FirstOrDefaultAsync();
            var empresa = config?.NomeEmpresa ?? "Empresa";
            var corMarca = CorMarcaEmail(config);

            var html = $"""
            <!DOCTYPE html>
            <html>
            <head><meta charset="utf-8"></head>
            <body style="font-family: 'Montserrat', Arial, sans-serif; background: #ffffff; padding: 20px;">
              <div style="max-width: 600px; margin: 0 auto; background: #fff; border: 1px solid #e4e4e7; border-radius: 12px; overflow: hidden;">
                <div style="background: {corMarca}; color: #fff; padding: 24px; text-align: center;">
                  <h1 style="margin: 0; font-family: 'Playfair Display', Georgia, serif; font-size: 22px;">{empresa}</h1>
                </div>
                <div style="padding: 32px;">
                  <h2 style="color: #f59e0b; margin-top: 0;">Saiu para Entrega 🚚</h2>
                  <p>Olá <strong>{pedido.Cliente.RazaoSocialNome}</strong>,</p>
                  <p>Boa notícia! Seu pedido <strong>#{pedido.Id}</strong> saiu para entrega.</p>
                  <div style="background: #fffbeb; border-left: 4px solid #f59e0b; padding: 16px; margin: 20px 0; border-radius: 4px;">
                    <p style="margin: 0;"><strong>Valor Total:</strong> R$ {pedido.ValorTotal:N2}</p>
                    <p style="margin: 8px 0 0 0;"><strong>Status:</strong> {pedido.Status}</p>
                  </div>
                  <p style="color: #666; font-size: 14px;">Fique atento! Em breve seu pedido chegará.</p>
                </div>
                <div style="background: #f9f9f9; padding: 16px; text-align: center; color: #999; font-size: 12px;">
                  {empresa} — Este é um e-mail automático.
                </div>
              </div>
            </body>
            </html>
            """;

            await EnviarEmailAsync(destinatario, $"Pedido #{pedido.Id} Saiu para Entrega — {empresa}", html);
        }

        public async Task NotificarProntoParaRetiradaAsync(Pedido pedido)
        {
            if (pedido.Cliente == null) return;
            var destinatario = pedido.Cliente.Email;
            if (string.IsNullOrEmpty(destinatario)) return;

            var config = await _context.ConfiguracoesSistema.FirstOrDefaultAsync();
            var empresa = config?.NomeEmpresa ?? "Empresa";
            var corMarca = CorMarcaEmail(config);

            var html = $"""
            <!DOCTYPE html>
            <html>
            <head><meta charset="utf-8"></head>
            <body style="font-family: 'Montserrat', Arial, sans-serif; background: #ffffff; padding: 20px;">
              <div style="max-width: 600px; margin: 0 auto; background: #fff; border: 1px solid #e4e4e7; border-radius: 12px; overflow: hidden;">
                <div style="background: {corMarca}; color: #fff; padding: 24px; text-align: center;">
                  <h1 style="margin: 0; font-family: 'Playfair Display', Georgia, serif; font-size: 22px;">{empresa}</h1>
                </div>
                <div style="padding: 32px;">
                  <h2 style="color: #8b5cf6; margin-top: 0;">Pronto para Retirada 🏪</h2>
                  <p>Olá <strong>{pedido.Cliente.RazaoSocialNome}</strong>,</p>
                  <p>Seu pedido <strong>#{pedido.Id}</strong> está pronto para retirada!</p>
                  <div style="background: #f5f3ff; border-left: 4px solid #8b5cf6; padding: 16px; margin: 20px 0; border-radius: 4px;">
                    <p style="margin: 0;"><strong>Valor Total:</strong> R$ {pedido.ValorTotal:N2}</p>
                    <p style="margin: 8px 0 0 0;"><strong>Status:</strong> {pedido.Status}</p>
                  </div>
                  <p style="color: #666; font-size: 14px;">Dirija-se ao local de retirada com um documento de identidade.</p>
                </div>
                <div style="background: #f9f9f9; padding: 16px; text-align: center; color: #999; font-size: 12px;">
                  {empresa} — Este é um e-mail automático.
                </div>
              </div>
            </body>
            </html>
            """;

            await EnviarEmailAsync(destinatario, $"Pedido #{pedido.Id} Pronto para Retirada — {empresa}", html);
        }

        public async Task NotificarCarrinhoAbandonadoAsync(Cliente cliente, List<CarrinhoItem> itens, string slug)
        {
            var destinatario = cliente.Email;
            if (string.IsNullOrEmpty(destinatario)) return;

            var config = await _context.ConfiguracoesSistema.FirstOrDefaultAsync();
            var empresa = config?.NomeEmpresa ?? "Empresa";
            var corMarca = CorMarcaEmail(config);

            var linhasProdutos = string.Join("", itens.Select(i =>
                $"""
                <tr>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #f0f0f0; font-size: 14px; color: #333;">{i.Produto?.Nome ?? $"Produto #{i.ProdutoId}"}</td>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #f0f0f0; font-size: 14px; color: #333; text-align: center;">{i.Quantidade}</td>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #f0f0f0; font-size: 14px; color: #333; text-align: right;">R$ {(i.Produto?.PrecoVarejo * i.Quantidade ?? 0):N2}</td>
                </tr>
                """));

            var valorTotal = itens.Sum(i => i.Produto?.PrecoVarejo * i.Quantidade ?? 0);
            var shopUrl = $"https://shop.focus-solutions.tech/{slug}/commerce?cpf={cliente.CpfCnpj}";

            var html = $"""
            <!DOCTYPE html>
            <html>
            <head><meta charset="utf-8"></head>
            <body style="font-family: 'Montserrat', Arial, sans-serif; background: #ffffff; padding: 20px;">
              <div style="max-width: 600px; margin: 0 auto; background: #fff; border: 1px solid #e4e4e7; border-radius: 12px; overflow: hidden;">
                <div style="background: {corMarca}; color: #fff; padding: 24px; text-align: center;">
                  <h1 style="margin: 0; font-family: 'Playfair Display', Georgia, serif; font-size: 22px;">{empresa}</h1>
                </div>
                <div style="padding: 32px;">
                  <h2 style="color: #f59e0b; margin-top: 0;">Seu carrinho está te esperando! 🛒</h2>
                  <p>Olá <strong>{cliente.RazaoSocialNome}</strong>,</p>
                  <p>Percebemos que você deixou alguns produtos no carrinho. Ainda dá tempo de finalizar sua compra!</p>

                  <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
                    <thead>
                      <tr style="background: #f9f9f9;">
                        <th style="padding: 10px 16px; text-align: left; font-size: 12px; text-transform: uppercase; color: #666;">Produto</th>
                        <th style="padding: 10px 16px; text-align: center; font-size: 12px; text-transform: uppercase; color: #666;">Qtd</th>
                        <th style="padding: 10px 16px; text-align: right; font-size: 12px; text-transform: uppercase; color: #666;">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {linhasProdutos}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colspan="2" style="padding: 16px; font-weight: bold; text-align: right; font-size: 15px; border-top: 2px solid #e5e5e5;">Total:</td>
                        <td style="padding: 16px; font-weight: bold; text-align: right; font-size: 15px; border-top: 2px solid #e5e5e5;">R$ {valorTotal:N2}</td>
                      </tr>
                    </tfoot>
                  </table>

                  <div style="text-align: center; margin: 24px 0;">
                    <a href="{shopUrl}" style="display: inline-block; background: {corMarca}; color: #fff; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 14px;">Finalizar Compra</a>
                  </div>

                  <p style="color: #999; font-size: 12px; text-align: center;">Este carrinho será mantido por mais alguns dias. Corra para não perder!</p>
                </div>
                <div style="background: #f9f9f9; padding: 16px; text-align: center; color: #999; font-size: 12px;">
                  {empresa} — Este é um e-mail automático.
                </div>
              </div>
            </body>
            </html>
            """;

            await EnviarEmailAsync(destinatario, $"Você esqueceu algo no carrinho! — {empresa}", html);
        }
    }
}

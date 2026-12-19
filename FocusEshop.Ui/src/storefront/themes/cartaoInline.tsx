import { CreditCard, Loader2 } from 'lucide-react';
import { useLoja } from './comum';

/**
 * Formulário de cartão do checkout.
 *
 * Funcionalidade compartilhada: o provedor monta os campos pelos ids abaixo,
 * então eles precisam existir (e só uma vez) em qualquer tema que ofereça
 * cartão. O desenho usa os tokens da loja, que já acompanham o tema.
 */
export function CartaoInline({
  className = '',
  classeCampo = '',
  classeRotulo = '',
}: {
  className?: string;
  classeCampo?: string;
  classeRotulo?: string;
}) {
  const { checkout } = useLoja();
  const ehCartao = checkout.pagamento === 'Cartão de Crédito' || checkout.pagamento === 'Cartão de Débito';
  if (!ehCartao || !checkout.cartaoOferecido) return null;

  const bloqueado = checkout.montandoCartaoInline || checkout.cobrandoCartao;
  const campo =
    `w-full rounded-xl border border-ecom-border bg-ecom-card p-3 text-base text-ecom-text outline-none transition-colors placeholder:text-ecom-muted focus:border-ecom-strong disabled:opacity-60 ${classeCampo}`;
  const rotulo = `mb-1 block text-[10px] font-semibold uppercase tracking-[0.16em] text-ecom-muted ${classeRotulo}`;

  return (
    <div className={`rounded-xl border border-ecom-border bg-ecom-surface/60 p-4 ${className}`}>
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ecom-text">
        <CreditCard size={16} className="text-ecom-strong" />
        Dados do cartão
        {checkout.montandoCartaoInline && <Loader2 size={13} className="animate-spin text-ecom-muted" />}
      </h3>

      {checkout.erroCartao && (
        <p className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-700">{checkout.erroCartao}</p>
      )}

      <form id="form-cartao-inline" className="space-y-3" onSubmit={(e) => e.preventDefault()}>
        <div>
          <label htmlFor="cartao-numero-inline" className={rotulo}>Número do cartão</label>
          <input id="cartao-numero-inline" type="text" inputMode="numeric" autoComplete="cc-number" className={campo} disabled={bloqueado} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="cartao-validade-inline" className={rotulo}>Validade</label>
            <input id="cartao-validade-inline" type="text" placeholder="MM/AA" autoComplete="cc-exp" className={campo} disabled={bloqueado} />
          </div>
          <div>
            <label htmlFor="cartao-cvv-inline" className={rotulo}>CVV</label>
            <input id="cartao-cvv-inline" type="text" inputMode="numeric" autoComplete="cc-csc" className={campo} disabled={bloqueado} />
          </div>
        </div>
        <div>
          <label htmlFor="cartao-titular-inline" className={rotulo}>Nome impresso no cartão</label>
          <input id="cartao-titular-inline" type="text" autoComplete="cc-name" className={campo} disabled={bloqueado} />
        </div>
        <div>
          <label htmlFor="cartao-email-inline" className={rotulo}>E-mail para o comprovante</label>
          <input id="cartao-email-inline" type="email" autoComplete="email" className={campo} disabled={bloqueado} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="cartao-tipo-documento-inline" className={rotulo}>Documento</label>
            <select id="cartao-tipo-documento-inline" className={campo} disabled={bloqueado}>
              <option value="">—</option>
              <option value="CPF">CPF</option>
              <option value="CNPJ">CNPJ</option>
            </select>
          </div>
          <div>
            <label htmlFor="cartao-documento-inline" className={rotulo}>Número</label>
            <input id="cartao-documento-inline" type="text" inputMode="numeric" className={campo} disabled={bloqueado} />
          </div>
        </div>
        <div>
          <label htmlFor="cartao-parcelas-inline" className={rotulo}>Parcelas</label>
          <select id="cartao-parcelas-inline" className={campo} disabled={bloqueado}>
            <option value="">—</option>
          </select>
        </div>

        <p className="text-[11px] leading-relaxed text-ecom-muted">
          Seus dados do cartão são preenchidos dentro do provedor, em campos que não pertencem a esta loja.
          Nós recebemos apenas a autorização da compra.
        </p>
      </form>
    </div>
  );
}

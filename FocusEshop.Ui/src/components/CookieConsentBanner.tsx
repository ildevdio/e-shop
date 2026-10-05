import { useEffect, useState } from 'react';
import { X, Cookie, Settings, ChevronDown, Check, Loader2 } from 'lucide-react';
import { setCookieConsent, hasValidConsent, type CookieConsent } from '../utils/cookies';

interface Props {
  /** Versão atual da política de privacidade da loja. */
  versaoPolitica: string;
  /** Texto do aviso de privacidade (para o link "Saiba mais"). */
  textoPolitica?: string;
}

export default function CookieConsentBanner({ versaoPolitica, textoPolitica }: Props) {
  const [visivel, setVisivel] = useState(false);
  const [expandido, setExpandido] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [consent, setConsent] = useState<CookieConsent>({
    necessario: true,
    analitico: false,
    marketing: false,
    versaoPolitica,
    aceitoEm: new Date().toISOString(),
  });

  useEffect(() => {
    // Só mostra se não há consentimento válido para a versão atual
    if (!hasValidConsent(versaoPolitica)) {
      // Pequeno delay para não piscar no primeiro paint
      const t = setTimeout(() => setVisivel(true), 300);
      return () => clearTimeout(t);
    }
  }, [versaoPolitica]);

  const handleAceitarTodos = async () => {
    setSalvando(true);
    setConsent({ ...consent, analitico: true, marketing: true, versaoPolitica, aceitoEm: new Date().toISOString() });
    setCookieConsent(consent);
    setVisivel(false);
    setSalvando(false);
  };

  const handleAceitarNecessarios = async () => {
    setSalvando(true);
    setConsent({ ...consent, analitico: false, marketing: false, versaoPolitica, aceitoEm: new Date().toISOString() });
    setCookieConsent(consent);
    setVisivel(false);
    setSalvando(false);
  };

  const handleSalvarPreferencias = async () => {
    setSalvando(true);
    setConsent({ ...consent, versaoPolitica, aceitoEm: new Date().toISOString() });
    setCookieConsent(consent);
    setVisivel(false);
    setExpandido(false);
    setSalvando(false);
  };

  if (!visivel) return null;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-[60] bg-white border-t border-gray-200 shadow-xl animate-slide-up"
      role="dialog"
      aria-label="Consentimento de cookies"
      aria-describedby="cookie-consent-desc"
      style={{ animation: 'slideUp 0.3s ease-out' }}
    >
      <div className="max-w-5xl mx-auto px-4 py-4">
        {/* Cabeçalho compacto */}
        <div className="flex items-start justify-between gap-4 mb-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
              <Cookie size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-gray-900 truncate">
                Usamos cookies para melhorar sua experiência
              </h3>
              <p id="cookie-consent-desc" className="text-sm text-gray-600 mt-0.5">
                Cookies necessários são essenciais para o funcionamento da loja.
                Cookies analíticos e de marketing nos ajudam a entender como você
                usa o site e a mostrar ofertas relevantes.
                {textoPolitica && (
                  <a
                    href="#"
                    onClick={(e) => { e.preventDefault(); setExpandido(true); }}
                    className="text-primary underline underline-offset-1 hover:text-primary/80 ml-1"
                  >
                    Saiba mais na nossa Política de Privacidade
                  </a>
                )}
              </p>
            </div>
          </div>

          <button
            onClick={() => { setVisivel(false); setCookieConsent({ ...consent, versaoPolitica, aceitoEm: new Date().toISOString() }); }}
            className="p-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors shrink-0"
            aria-label="Fechar banner de cookies"
          >
            <X size={18} />
          </button>
        </div>

        {/* Detalhes expansíveis */}
        {expandido && (
          <div className="border-t border-gray-200 pt-4 mt-2 space-y-4 animate-fade-in" style={{ animation: 'fadeIn 0.2s ease-out' }}>
            <div>
              <h4 className="font-medium text-gray-900 mb-2">O que cada tipo faz</h4>
              <div className="space-y-3 text-sm">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled
                    checked
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  <div>
                    <p className="font-medium text-gray-900">Necessários <span className="text-xs text-gray-500 font-normal">(sempre ativos)</span></p>
                    <p className="text-gray-600">Permitem navegar no site, acessar áreas seguras, manter itens no carrinho e processar seu pedido. Sem estes a loja não funciona.</p>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consent.analitico}
                    onChange={(e) => setConsent(c => ({ ...c, analitico: e.target.checked }))}
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  <div>
                    <p className="font-medium text-gray-900">Analíticos</p>
                    <p className="text-gray-600">Ajudam a entender como visitantes interagem com a loja (páginas visitadas, tempo de permanência, erros). Usamos Google Analytics / Meta Pixel.</p>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consent.marketing}
                    onChange={(e) => setConsent(c => ({ ...c, marketing: e.target.checked }))}
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  <div>
                    <p className="font-medium text-gray-900">Marketing</p>
                    <p className="text-gray-600">Permitem mostrar anúncios personalizados e medir a eficácia de campanhas. Podemos compartilhar identificadores pseudonimizados com parceiros (Meta, Google Ads).</p>
                  </div>
                </label>
              </div>
            </div>

            {textoPolitica && (
              <details className="bg-gray-50 rounded-xl p-4">
                <summary className="font-medium text-gray-900 cursor-pointer flex items-center gap-2">
                  <Settings size={16} /> Política de Privacidade completa
                </summary>
                <div className="mt-3 text-sm text-gray-700 whitespace-pre-wrap max-h-60 overflow-y-auto">
                  {textoPolitica}
                </div>
              </details>
            )}

            <div className="flex flex-wrap gap-3 pt-2 border-t border-gray-200">
              <button
                onClick={handleAceitarTodos}
                disabled={salvando}
                className="flex-1 min-w-[140px] py-2.5 rounded-xl bg-primary text-white font-medium hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
              >
                {salvando ? <Loader2 size={16} className="animate-spin" /> : <> Aceitar todos <Check size={16} /></> }
              </button>
              <button
                onClick={handleSalvarPreferencias}
                disabled={salvando}
                className="flex-1 min-w-[140px] py-2.5 rounded-xl border border-gray-300 bg-white text-gray-700 font-medium hover:bg-gray-50 transition-colors"
              >
                Salvar preferências
              </button>
              <button
                onClick={handleAceitarNecessarios}
                disabled={salvando}
                className="flex-1 min-w-[140px] py-2.5 rounded-xl border border-gray-300 bg-white text-gray-700 font-medium hover:bg-gray-50 transition-colors"
              >
                Apenas necessários
              </button>
            </div>
          </div>
        )}

        {/* Botão para expandir quando colapsado */}
        {!expandido && (
          <button
            onClick={() => setExpandido(true)}
            className="w-full text-left text-sm text-primary hover:text-primary/80 font-medium flex items-center justify-center gap-1 py-2"
          >
            <ChevronDown size={16} /> Ver detalhes e personalizar
          </button>
        )}
      </div>

      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(100%); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .animate-slide-up { animation: slideUp 0.3s ease-out; }
        .animate-fade-in { animation: fadeIn 0.2s ease-out; }
      `}</style>
    </div>
  );
}
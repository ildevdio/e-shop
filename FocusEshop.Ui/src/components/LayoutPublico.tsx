import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import CookieConsentBanner from './CookieConsentBanner';
import { getPoliticaPrivacidade, type PoliticaPrivacidade } from '../services/privacidadeService';

export default function LayoutPublico() {
  const [politica, setPolitica] = useState<PoliticaPrivacidade | null>(null);

  useEffect(() => {
    getPoliticaPrivacidade().then(setPolitica);
  }, []);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <div className="flex flex-1 flex-col h-full overflow-hidden min-w-0">
        <main className="relative flex-1 overflow-hidden">
          <div className="relative z-10 h-full overflow-y-auto overflow-x-hidden overscroll-contain">
            <Outlet />
          </div>
        </main>
      </div>

      {politica && (
        <CookieConsentBanner
          versaoPolitica={politica.versao}
          textoPolitica={politica.texto}
        />
      )}
    </div>
  );
}

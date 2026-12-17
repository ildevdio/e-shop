import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useSistemaStore } from '../store/sistemaStore';
import { parseLinktreeAparencia, parseLinktreeBlocos, resolverBlocosPagina, type LinktreeFilial } from '../types/linktree';
import { linktreeService } from '../services/linktreeService';
import { midiaUrl } from '../utils/imageUrl';
import PaginaLinktree from '../components/PaginaLinktree';

/**
 * Página pública de links.
 *
 * O que mudou em relação à versão anterior, e por quê:
 *
 * - Os blocos passam por `parseLinktreeBlocos`, que descarta o que não
 *   entende. Antes, um texto de configuração que não fosse o array esperado
 *   caía num `catch` que só escrevia no console, e a página ficava em branco
 *   sem dizer nada nem ao comerciante nem ao cliente.
 * - "Nunca configurado" e "configurado vazio" deixaram de ser a mesma coisa.
 *   Sem configuração entra o link automático para a loja, que é o
 *   comportamento antigo; com uma lista vazia a página diz que está vazia, em
 *   vez de inventar um link que ninguém pediu.
 * - As filiais só são buscadas quando existe um bloco de filiais. Uma página
 *   com três links de WhatsApp não deveria gastar uma requisição para descobrir
 *   que não tem rede.
 */
export default function Links() {
  const { slug } = useParams();
  const config = useSistemaStore((state) => state.config);
  const aparencia = parseLinktreeAparencia(config.linktreeAparencia);
  const corPrincipal = config.corPrincipal || '#10b981';

  const blocos = parseLinktreeBlocos(config.linksBio);
  const [filiais, setFiliais] = useState<LinktreeFilial[]>([]);
  const [filiaisCarregando, setFiliaisCarregando] = useState(false);

  const precisaDeFiliais = (blocos ?? []).some((b) => b.tipo === 'filial');

  useEffect(() => {
    document.title = `Links - ${config.nomeEmpresa}`;
  }, [config.nomeEmpresa]);

  useEffect(() => {
    if (!precisaDeFiliais) {
      setFiliais([]);
      setFiliaisCarregando(false);
      return;
    }

    let cancelado = false;
    setFiliaisCarregando(true);

    linktreeService.filiaisPublicas().then((lista) => {
      if (cancelado) return;
      setFiliais(lista);
      setFiliaisCarregando(false);
    });

    return () => {
      cancelado = true;
    };
  }, [precisaDeFiliais]);

  const resolvido = resolverBlocosPagina(blocos, slug);

  return (
    <div className="min-h-screen flex flex-col">
      <PaginaLinktree
        blocos={resolvido.blocos}
        aparencia={aparencia}
        corPrincipal={corPrincipal}
        logo={midiaUrl(config.logoUrl)}
        nomeEmpresa={config.nomeEmpresa}
        slogan={config.slogan}
        filiais={filiais}
        filiaisCarregando={filiaisCarregando}
        semBlocos={
          <p className="text-sm text-center text-gray-400 py-6">
            {resolvido.padraoAplicado
              ? 'Link automático para a loja, enquanto a página não for configurada.'
              : 'Esta página ainda não tem links publicados.'}
          </p>
        }
      />
    </div>
  );
}

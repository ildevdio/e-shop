import {
  LINKTREE_CLASSE_BOTAO,
  classeFonteTitulo,
  classeRaioAvatar,
  estiloCaixaBotaoLinktree,
  estiloFundoLinktree,
  estiloTextoBotaoLinktree,
  linktreeTemaEscuro,
  type LinktreeAparencia,
  type LinktreeBloco,
  type LinktreeFilial,
} from '../types/linktree';
import { logoFocusPorFundo } from '../utils/imageUrl';
import { urlSegura } from '../utils/urlSegura';
import { LinkIcon } from 'lucide-react';

/**
 * A página de links inteira: fundo, logo, nome, slogan, botões e rodapé.
 *
 * Existe como um componente só porque a página pública e a prévia do editor
 * precisam mostrar a mesma coisa. Se a prévia tivesse o seu próprio
 * desenho, ela passaria a ser uma segunda versão da página, capaz de divergir
 * da primeira em cada detalhe — e uma prévia que promete uma coisa e entrega
 * outra é pior do que a ausência de prévia, porque o comerciante confia nela.
 *
 * Por isso o componente não sabe se está na vitrine ou no painel. Ele recebe
 * os blocos e desenha. Quem sabe o contexto é quem chama.
 */
export default function PaginaLinktree({
  blocos,
  aparencia,
  corPrincipal,
  logo,
  nomeEmpresa,
  slogan,
  filiais,
  filiaisCarregando,
  semBlocos,
}: {
  blocos: LinktreeBloco[];
  aparencia: LinktreeAparencia;
  corPrincipal: string;
  logo?: string;
  nomeEmpresa: string;
  slogan?: string | null;
  filiais: LinktreeFilial[];
  filiaisCarregando: boolean;
  /** O que aparece quando não há bloco nenhum. A página pública e a prévia contam histórias diferentes aqui. */
  semBlocos?: React.ReactNode;
}) {
  const escuro = linktreeTemaEscuro(aparencia.temaFundo);
  const estiloCaixa = estiloCaixaBotaoLinktree(aparencia, corPrincipal);
  const estiloTexto = estiloTextoBotaoLinktree(aparencia.formatoBotao, corPrincipal, escuro);
  const sombraBorda = escuro ? 'border-white/20' : 'border-gray-100';
  const textoTitulo = escuro ? 'text-white' : 'text-gray-900';
  const textoSecundario = escuro ? 'text-white/70' : 'text-gray-500';
  const textoFraco = escuro ? 'text-white/50' : 'text-gray-400';

  return (
    <div
      className="w-full flex-1 flex flex-col items-center py-12 px-4"
      style={estiloFundoLinktree(aparencia)}
    >
      <div className="w-full max-w-md flex flex-col items-center">
        {logo ? (
          <img
            src={logo}
            alt={nomeEmpresa}
            className={`w-24 h-24 object-cover shadow-md mb-4 border-2 ${sombraBorda} ${classeRaioAvatar(aparencia.formatoAvatar)}`}
          />
        ) : (
          <div
            className={`w-24 h-24 shadow-md mb-4 bg-gray-200 flex items-center justify-center border-2 ${sombraBorda} text-gray-400 ${classeRaioAvatar(aparencia.formatoAvatar)}`}
          >
            <LinkIcon size={32} />
          </div>
        )}

        <h1 className={`text-xl font-bold mb-1 ${textoTitulo} ${classeFonteTitulo(aparencia.fonteTitulo)}`}>
          {nomeEmpresa}
        </h1>
        {aparencia.mostrarSlogan && slogan && (
          <p className={`text-sm mb-8 text-center ${textoSecundario}`}>{slogan}</p>
        )}

        {blocos.length === 0 ? (
          <div className="w-full">{semBlocos}</div>
        ) : (
          <div className="w-full flex flex-col gap-4">
            {blocos.map((bloco, indice) =>
              bloco.tipo === 'filial' ? (
                <BlocoFilial
                  key={`filial-${indice}`}
                  bloco={bloco}
                  filiais={filiais}
                  carregando={filiaisCarregando}
                  classe={LINKTREE_CLASSE_BOTAO}
                  estilo={{ ...estiloCaixa, ...estiloTexto }}
                  sombraHover={aparencia.formatoBotao === 'cheio'}
                />
              ) : (
                <a
                  key={`link-${indice}`}
                  href={urlSegura(bloco.url) ?? '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${LINKTREE_CLASSE_BOTAO} ${aparencia.formatoBotao === 'cheio' ? 'hover:shadow-lg' : ''}`}
                  style={{ ...estiloCaixa, ...estiloTexto }}
                >
                  {bloco.icone && <span>{bloco.icone}</span>}
                  {bloco.titulo}
                </a>
              ),
            )}
          </div>
        )}

        <div className="mt-16 flex flex-col items-center gap-2 text-center">
          <a
            href="https://focus-solutions.tech"
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-2 text-xs font-semibold transition-opacity hover:opacity-100 ${textoFraco}`}
          >
            <span>Desenvolvido por</span>
            <img
              src={logoFocusPorFundo('/focus-wordmark-branco.svg', escuro ? 'escuro' : 'claro')}
              alt="Focus"
              className="h-4 w-auto object-contain opacity-90"
            />
          </a>
        </div>
      </div>
    </div>
  );
}

/**
 * Um bloco de filiais vira um botão por filial.
 *
 * O destino é montado aqui e não vem do bloco: quem configura a página escreve
 * "minhas outras lojas", não o slug de cada loja. O slug muda quando a loja
 * troca de nome e ninguém deveria ter que reconfigurar a bio por causa disso.
 *
 * Loja sem filiais não desenha nada. O bloco configurado numa loja que ainda
 * não tem rede é uma configuração normal, e um título sozinho no meio da
 * página seria pior que a ausência dele.
 */
function BlocoFilial({
  bloco,
  filiais,
  carregando,
  classe,
  estilo,
  sombraHover,
}: {
  bloco: Extract<LinktreeBloco, { tipo: 'filial' }>;
  filiais: LinktreeFilial[];
  carregando: boolean;
  classe: string;
  estilo: React.CSSProperties;
  sombraHover: boolean;
}) {
  if (carregando || filiais.length === 0) return null;

  return (
    <>
      {bloco.titulo && (
        <p className="text-xs uppercase tracking-widest font-semibold opacity-70 pt-2">{bloco.titulo}</p>
      )}
      {filiais.map((filial) => (
        <a
          key={filial.slug}
          href={`/${filial.slug}/commerce`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${classe} ${sombraHover ? 'hover:shadow-lg' : ''}`}
          style={estilo}
        >
          {filial.logoUrl && <img src={filial.logoUrl} alt="" className="w-5 h-5 rounded object-cover" />}
          <span className="flex flex-col items-center leading-tight">
            <span>{filial.nomeEmpresa}</span>
            {filial.cidade && <span className="text-xs font-normal opacity-80">{filial.cidade}</span>}
          </span>
        </a>
      ))}
    </>
  );
}

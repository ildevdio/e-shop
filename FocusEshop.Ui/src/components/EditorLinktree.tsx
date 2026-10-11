import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  Link2,
  Palette,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  LINKTREE_MAXIMO_BLOCOS,
  LINKTREE_MAXIMO_ICONE,
  LINKTREE_MAXIMO_TITULO,
  LINKTREE_MAXIMO_URL,
  blocoIncompleto,
  parseLinktreeBlocos,
  resolverBlocosPagina,
  serializarLinktreeBlocos,
  type LinktreeAparencia,
  type LinktreeBloco,
  type LinktreeFilial,
} from '../types/linktree';
import { linktreeService } from '../services/linktreeService';
import { midiaUrl } from '../utils/imageUrl';
import PaginaLinktree from './PaginaLinktree';

/**
 * Editor da página de links.
 *
 * Este componente nasceu porque o editor anterior era um campo de texto com
 * JSON dentro. Ele funcionava, e era o oposto do que a página precisa ser: uma
 * loja que vende pela bio do Instagram não escreve array JSON, ela arrasta
 * linhas e escreve "Loja Virtual" e "https://wa.me/...". Exigir JSON para
 * cadastrar um número de WhatsApp não é exigência técnica, é só uma parede
 * entre o comerciante e a própria vitrine dele.
 *
 * Três decisões que valem explicar:
 *
 * - <b>A prévia usa a página de verdade.</b> Ela não redesenha os botões, ela
 *   instancia o mesmo componente que a vitrine pública instancia. Se a prévia
 *   e a página divergissem, quem confiasse na prévia publicaria algo diferente
 *   do que viu.
 *
 * - <b>A lista de filiais vem do mesmo endpoint da vitrine.</b> Não da versão
 *   de painel. Uma prévia alimentada por outra fonte é um desenho, não uma
 *   previsão do que o cliente vai ver.
 *
 * - <b>Este editor não reimplementa as regras de endereço.</b> A allowlist de
 *   esquemas mora no servidor, e reescrevê-la aqui criaria duas listas que
 *   divergem no primeiro ajuste de um lado só. O editor marca o que está
 *   faltando para salvar e mostra o que o servidor recusou, com o número do
 *   link. Quem decide o que é válido continua sendo quem grava.
 */
export default function EditorLinktree({
  slug,
  nomeEmpresa,
  slogan,
  logoUrl,
  corPrincipal,
  linksBio,
  aparencia,
  onLinksChange,
  onAparenciaChange,
  erros,
}: {
  slug: string;
  nomeEmpresa: string;
  slogan?: string | null;
  logoUrl?: string | null;
  corPrincipal: string;
  linksBio: string;
  aparencia: LinktreeAparencia;
  onLinksChange: (valor: string) => void;
  onAparenciaChange: (aparencia: LinktreeAparencia) => void;
  /** Erros devolvidos pelo servidor ao salvar. A regra é dele; aqui só se mostra. */
  erros: string[];
}) {
  // `null` significa "nunca configurado" e o editor precisa saber disso: é a
  // diferença entre mostrar o link padrão e mostrar a lista vazia na prévia.
  const [blocos, setBlocos] = useState<LinktreeBloco[] | null>(() => parseLinktreeBlocos(linksBio));
  // Ref para evitar loop de sincronização: true quando a mudança veio do parent
  const syncFromParent = useRef(false);
  const [filiais, setFiliais] = useState<LinktreeFilial[]>([]);
  const [filiaisCarregando, setFiliaisCarregando] = useState(true);
  const [mostrarPrevia, setMostrarPrevia] = useState(true);

  // Sincroniza do parent apenas na montagem ou quando o parent muda "por fora"
  // (ex: troca de loja). Mudanças locais não disparam este effect.
  useEffect(() => {
    if (!syncFromParent.current) return;
    setBlocos(parseLinktreeBlocos(linksBio));
  }, [linksBio]);

  useEffect(() => {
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
  }, []);

  const gravar = (proximos: LinktreeBloco[] | null) => {
    setBlocos(proximos);
    // Marca que a mudança veio daqui para evitar loop no useEffect de sincronização
    syncFromParent.current = true;
    onLinksChange(serializarLinktreeBlocos(proximos));
    // Reseta após o parent processar (próximo tick)
    queueMicrotask(() => { syncFromParent.current = false; });
  };

  const trocar = (indice: number, mudanca: Partial<LinktreeBloco>) => {
    if (blocos === null) return;
    const copia = blocos.slice();
    copia[indice] = { ...copia[indice], ...mudanca } as LinktreeBloco;
    gravar(copia);
  };

  const mover = (indice: number, delta: number) => {
    if (blocos === null) return;
    const destino = indice + delta;
    if (destino < 0 || destino >= blocos.length) return;
    const copia = blocos.slice();
    const [tirado] = copia.splice(indice, 1);
    copia.splice(destino, 0, tirado);
    gravar(copia);
  };

  const remover = (indice: number) => {
    if (blocos === null) return;
    const copia = blocos.slice();
    copia.splice(indice, 1);
    gravar(copia);
  };

  const adicionarLink = () => {
    const atuais = blocos ?? [];
    if (atuais.length >= LINKTREE_MAXIMO_BLOCOS) return;
    // Inicializa com placeholder para sobreviver ao round-trip serializar/parse
    // (parseLinktreeBlocos descarta links sem título OU sem url)
    gravar([...atuais, { tipo: 'link', titulo: 'Novo link', url: '#' }]);
  };

  const alternarBlocoFilial = () => {
    const atuais = blocos ?? [];
    const existe = atuais.some((b) => b.tipo === 'filial');
    if (existe) {
      gravar(atuais.filter((b) => b.tipo !== 'filial'));
      return;
    }
    gravar([...atuais, { tipo: 'filial' }]);
  };

  const temBlocoFilial = (blocos ?? []).some((b) => b.tipo === 'filial');
  const resolvido = resolverBlocosPagina(blocos, slug);
  const incompletos = (blocos ?? []).filter(blocoIncompleto).length;
  const noLimite = (blocos?.length ?? 0) >= LINKTREE_MAXIMO_BLOCOS;

  return (
    <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 mt-6">
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-gray-800 flex items-center gap-2">
          <Link2 size={18} className="text-black" /> Página de Links
        </h3>
        <a
          href={`/${slug}/links`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-bold bg-white border border-gray-200 hover:bg-gray-50 px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-sm text-gray-700"
        >
          <ExternalLink size={14} /> Ver Página
        </a>
      </div>
      <p className="text-[12px] text-gray-500 mb-5">
        A página que você coloca na bio do Instagram ou do WhatsApp para centralizar o acesso à loja.
        Arraste a ordem com as setas — a ordem daqui é a ordem que o cliente vê.
      </p>

      {erros.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-5">
          <p className="text-sm font-semibold text-red-800 mb-1.5">O servidor recusou esta página:</p>
          <ul className="list-disc pl-5 space-y-1">
            {erros.map((erro) => (
              <li key={erro} className="text-[13px] text-red-700">
                {erro}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ---- A lista ---- */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-semibold text-gray-800">
              Links
              <span className="ml-2 text-xs font-normal text-gray-400">
                {blocos?.length ?? 0} de {LINKTREE_MAXIMO_BLOCOS}
              </span>
            </span>
            {incompletos > 0 && (
              <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 rounded-lg">
                {incompletos} sem título ou endereço
              </span>
            )}
          </div>

          {blocos !== null && blocos.length === 0 && (
            <div className="border border-dashed border-gray-300 rounded-xl p-6 text-center bg-white">
              <p className="text-sm text-gray-600 mb-1 font-medium">Nenhum link na página.</p>
              <p className="text-xs text-gray-400">
                Enquanto não houver link, a página fica vazia para quem chega por ela.
              </p>
            </div>
          )}

          {blocos === null && (
            <div className="border border-dashed border-amber-300 rounded-xl p-4 bg-amber-50/50 mb-3">
              <p className="text-[13px] text-amber-900">
                Esta loja ainda não configurou a página. Quem abrir o endereço dela vê um link
                automático para a loja virtual. Ao adicionar o primeiro link abaixo, o link
                automático sai de cena.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-3">
            {(blocos ?? []).map((bloco, indice) => (
              <LinhaBloco
                key={`${bloco.tipo}-${indice}`}
                bloco={bloco}
                indice={indice}
                total={blocos?.length ?? 0}
                slug={slug}
                onTrocar={(mudanca) => trocar(indice, mudanca)}
                onMover={(delta) => mover(indice, delta)}
                onRemover={() => remover(indice)}
              />
            ))}
          </div>

          <div className="flex flex-wrap gap-2 mt-4">
            <button
              type="button"
              onClick={adicionarLink}
              disabled={noLimite}
              className="text-xs font-bold bg-white border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-2 rounded-lg flex items-center gap-1.5 text-gray-700"
            >
              <Plus size={14} /> Adicionar link
            </button>
            <button
              type="button"
              onClick={alternarBlocoFilial}
              disabled={noLimite && !temBlocoFilial}
              className={`text-xs font-bold border px-3 py-2 rounded-lg flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed ${
                temBlocoFilial
                  ? 'border-primary text-primary bg-primary/5'
                  : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-700'
              }`}
            >
              <Building2 size={14} />
              {temBlocoFilial ? 'Remover bloco de filiais' : 'Mostrar outras filiais'}
            </button>
          </div>

          {noLimite && (
            <p className="text-xs text-amber-700 mt-2">
              A página chega a {LINKTREE_MAXIMO_BLOCOS} links. Uma bio com mais disso deixa de
              ser uma bio — apague algum para incluir outro.
            </p>
          )}

          {temBlocoFilial && (
            <p className="text-[12px] text-gray-500 mt-3">
              {filiaisCarregando
                ? 'Procurando as filiais da rede...'
                : filiais.length === 0
                  ? 'Esta loja não tem outras filiais cadastradas, então o bloco não vai aparecer na página. Ele fica salvo, e passa a aparecer se a rede crescer.'
                  : `Aparecerão ${filiais.length} ${filiais.length === 1 ? 'filial' : 'filiais'}: ${filiais
                      .map((f) => f.nomeEmpresa)
                      .join(', ')}.`}
            </p>
          )}
        </div>

        {/* ---- A prévia ---- */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
              <Eye size={14} /> Prévia
            </span>
            <button
              type="button"
              onClick={() => setMostrarPrevia((v) => !v)}
              className="text-xs text-gray-500 hover:text-gray-800 flex items-center gap-1"
            >
              {mostrarPrevia ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>

          {mostrarPrevia && (
            <div className="border border-gray-200 rounded-2xl overflow-hidden bg-white">
              <div className="max-h-[560px] overflow-y-auto flex">
                <PaginaLinktree
                  blocos={resolvido.blocos}
                  aparencia={aparencia}
                  corPrincipal={corPrincipal}
                  logo={midiaUrl(logoUrl)}
                  nomeEmpresa={nomeEmpresa}
                  slogan={slogan}
                  filiais={filiais}
                  filiaisCarregando={filiaisCarregando}
                  semBlocos={
                    <p className="text-sm text-center text-gray-400 py-6">
                      {resolvido.padraoAplicado
                        ? 'Link automático para a loja, enquanto a página não for configurada.'
                        : 'Nenhum link publicado nesta página.'}
                    </p>
                  }
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <AparenciaLinktree aparencia={aparencia} onChange={onAparenciaChange} />
    </div>
  );
}

/** Uma linha da lista: os controles do bloco, ou o bloco de filiais inteiro. */
function LinhaBloco({
  bloco,
  indice,
  total,
  slug,
  onTrocar,
  onMover,
  onRemover,
}: {
  bloco: LinktreeBloco;
  indice: number;
  total: number;
  slug: string;
  onTrocar: (mudanca: Partial<LinktreeBloco>) => void;
  onMover: (delta: number) => void;
  onRemover: () => void;
}) {
  const campo = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white';

  if (bloco.tipo === 'filial') {
    return (
      <div className="border border-primary/30 bg-primary/5 rounded-xl p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-primary flex items-center gap-1.5">
            <Building2 size={14} /> Bloco de filiais
          </span>
          <ControlesLinha indice={indice} total={total} onMover={onMover} onRemover={onRemover} />
        </div>
        <label className="block text-[11px] font-medium text-gray-600 mb-1">
          Título do bloco (opcional)
        </label>
        <input
          type="text"
          maxLength={LINKTREE_MAXIMO_TITULO}
          value={bloco.titulo ?? ''}
          onChange={(e) => onTrocar({ titulo: e.target.value })}
          placeholder="Nossas lojas"
          className={campo}
        />
        <p className="text-[11px] text-gray-500 mt-1.5">
          Aparece acima dos botões das filiais. Sem título, o bloco vai direto aos botões.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`border rounded-xl p-3 bg-white ${
        blocoIncompleto(bloco) ? 'border-amber-300' : 'border-gray-200'
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-bold text-gray-400">
          LINK {indice + 1}
          {blocoIncompleto(bloco) && <span className="ml-2 text-amber-700">incompleto</span>}
        </span>
        <ControlesLinha indice={indice} total={total} onMover={onMover} onRemover={onRemover} />
      </div>

      <div className="flex gap-2">
        <div className="w-14 shrink-0">
          <label className="block text-[11px] font-medium text-gray-600 mb-1">Ícone</label>
          <input
            type="text"
            maxLength={LINKTREE_MAXIMO_ICONE}
            value={bloco.icone ?? ''}
            onChange={(e) => onTrocar({ icone: e.target.value })}
            placeholder="🛒"
            title="Um emoji, se quiser"
            className={`${campo} text-center`}
          />
        </div>
        <div className="flex-1 min-w-0">
          <label className="block text-[11px] font-medium text-gray-600 mb-1">Título</label>
          <input
            type="text"
            maxLength={LINKTREE_MAXIMO_TITULO}
            value={bloco.titulo}
            onChange={(e) => onTrocar({ titulo: e.target.value })}
            placeholder="Loja Virtual"
            className={campo}
          />
        </div>
      </div>

      <div className="mt-2">
        <label className="block text-[11px] font-medium text-gray-600 mb-1">Endereço</label>
        <input
          type="text"
          maxLength={LINKTREE_MAXIMO_URL}
          value={bloco.url}
          onChange={(e) => onTrocar({ url: e.target.value })}
          placeholder={`https://wa.me/5511999999999  ou  /${slug}/commerce`}
          className={`${campo} font-mono text-[13px]`}
        />
        <p className="text-[11px] text-gray-400 mt-1">
          Endereço completo começando com <code>https://</code>, ou um caminho interno começando com{' '}
          <code>/</code>.
        </p>
      </div>
    </div>
  );
}

function ControlesLinha({
  indice,
  total,
  onMover,
  onRemover,
}: {
  indice: number;
  total: number;
  onMover: (delta: number) => void;
  onRemover: () => void;
}) {
  const botao =
    'w-7 h-7 rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center';

  return (
    <div className="flex gap-1">
      <button type="button" onClick={() => onMover(-1)} disabled={indice === 0} className={botao} title="Mover para cima">
        <ChevronUp size={14} />
      </button>
      <button
        type="button"
        onClick={() => onMover(1)}
        disabled={indice === total - 1}
        className={botao}
        title="Mover para baixo"
      >
        <ChevronDown size={14} />
      </button>
      <button
        type="button"
        onClick={onRemover}
        className={`${botao} hover:text-red-600 hover:border-red-200`}
        title="Remover"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}

/**
 * Aparência da página.
 *
 * Estes controles já existiam e funcionam; foram trazidos para cá junto com o
 * editor porque a aparência e os blocos são a mesma tela para quem configura, e
 * a prévia só faz sentido quando muda as duas coisas de uma vez. A forma dos
 * botões é desenhada pelas funções puras de <code>types/linktree</code>, que
 * a prévia e a página pública usam em conjunto.
 */
function AparenciaLinktree({
  aparencia,
  onChange,
}: {
  aparencia: LinktreeAparencia;
  onChange: (aparencia: LinktreeAparencia) => void;
}) {
  const campo =
    'w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary';
  const rotulo = 'block text-sm font-medium text-gray-700 mb-1';

  return (
    <div className="mt-6 pt-5 border-t border-gray-200">
      <h4 className="text-sm font-semibold text-gray-800 mb-3 flex items-center gap-2">
        <Palette size={15} /> Aparência da Página
      </h4>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={rotulo}>Tema de Fundo</label>
          <select
            value={aparencia.temaFundo}
            onChange={(e) => onChange({ ...aparencia, temaFundo: e.target.value as LinktreeAparencia['temaFundo'] })}
            className={campo}
          >
            <option value="claro">Claro</option>
            <option value="escuro">Escuro</option>
            <option value="gradiente">Gradiente</option>
            <option value="imagem">Imagem</option>
          </select>
        </div>
        <div>
          <label className={rotulo}>Formato dos Botões</label>
          <select
            value={aparencia.formatoBotao}
            onChange={(e) => onChange({ ...aparencia, formatoBotao: e.target.value as LinktreeAparencia['formatoBotao'] })}
            className={campo}
          >
            <option value="cheio">Cheio</option>
            <option value="outline">Contorno</option>
            <option value="soft">Suave</option>
          </select>
        </div>

        {aparencia.temaFundo === 'claro' && (
          <div>
            <label className={rotulo}>Cor do Fundo</label>
            <input
              type="color"
              value={aparencia.corFundo1}
              onChange={(e) => onChange({ ...aparencia, corFundo1: e.target.value })}
              className="w-full h-[42px] border border-gray-200 rounded-xl px-1 cursor-pointer bg-white"
            />
          </div>
        )}
        {aparencia.temaFundo === 'gradiente' && (
          <>
            <div>
              <label className={rotulo}>Gradiente - Cor Inicial</label>
              <input
                type="color"
                value={aparencia.corFundo1}
                onChange={(e) => onChange({ ...aparencia, corFundo1: e.target.value })}
                className="w-full h-[42px] border border-gray-200 rounded-xl px-1 cursor-pointer bg-white"
              />
            </div>
            <div>
              <label className={rotulo}>Gradiente - Cor Final</label>
              <input
                type="color"
                value={aparencia.corFundo2}
                onChange={(e) => onChange({ ...aparencia, corFundo2: e.target.value })}
                className="w-full h-[42px] border border-gray-200 rounded-xl px-1 cursor-pointer bg-white"
              />
            </div>
          </>
        )}
        {aparencia.temaFundo === 'imagem' && (
          <>
            <div className="col-span-1 sm:col-span-2">
              <label className={rotulo}>Imagem de Fundo (URL)</label>
              <input
                type="text"
                value={aparencia.imagemFundoUrl}
                onChange={(e) => onChange({ ...aparencia, imagemFundoUrl: e.target.value })}
                className={campo}
                placeholder="https://..."
              />
            </div>
            <div className="col-span-1 sm:col-span-2">
              <label className={rotulo}>Escurecer Imagem: {aparencia.escurecerImagem}%</label>
              <input
                type="range"
                min={0}
                max={90}
                value={aparencia.escurecerImagem}
                onChange={(e) => onChange({ ...aparencia, escurecerImagem: Number(e.target.value) })}
                className="w-full accent-primary"
              />
            </div>
          </>
        )}

        <div>
          <label className={rotulo}>Arredondamento dos Botões: {aparencia.raioBotao}px</label>
          <input
            type="range"
            min={0}
            max={40}
            value={aparencia.raioBotao}
            onChange={(e) => onChange({ ...aparencia, raioBotao: Number(e.target.value) })}
            className="w-full accent-primary"
          />
        </div>
        <div>
          <label className={rotulo}>Formato do Logo</label>
          <select
            value={aparencia.formatoAvatar}
            onChange={(e) => onChange({ ...aparencia, formatoAvatar: e.target.value as LinktreeAparencia['formatoAvatar'] })}
            className={campo}
          >
            <option value="circular">Circular</option>
            <option value="arredondado">Arredondado</option>
            <option value="quadrado">Quadrado</option>
          </select>
        </div>
        <div>
          <label className={rotulo}>Fonte do Título</label>
          <select
            value={aparencia.fonteTitulo}
            onChange={(e) => onChange({ ...aparencia, fonteTitulo: e.target.value as LinktreeAparencia['fonteTitulo'] })}
            className={campo}
          >
            <option value="padrao">Padrão</option>
            <option value="serifada">Serifada</option>
          </select>
        </div>
        <div className="flex items-end">
          <label className="flex items-center justify-between w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 cursor-pointer">
            <span className="text-sm font-medium text-gray-900">Mostrar Slogan</span>
            <input
              type="checkbox"
              checked={aparencia.mostrarSlogan}
              onChange={(e) => onChange({ ...aparencia, mostrarSlogan: e.target.checked })}
              className="h-5 w-5 accent-primary"
            />
          </label>
        </div>
      </div>
    </div>
  );
}

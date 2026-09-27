import { useCallback, useEffect, useRef, useState } from 'react';
import { Printer, AlertTriangle, ArrowLeft, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import {
  impressaoService,
  ErroImpressao,
  type ConteudoEtiqueta,
  type DimensaoEtiqueta,
  type TrabalhoImpressao,
} from '../services/impressaoService';
import { posicionarModulos, viewBoxDoCodigoBarras } from '../utils/codigoBarras';

interface Props {
  trabalhoId: number;
  /** Volta para a fila depois de imprimir. */
  onVoltar?: () => void;
  /** Avisa a fila de que algo mudou. */
  onAtualizado?: (trabalho: TrabalhoImpressao) => void;
}

/**
 * Tela de impressão de uma etiqueta.
 *
 * Duas coisas acontecem aqui e elas não podem se misturar:
 *
 * 1. **O papel sai do documento do servidor.** O HTML com `@page { size: }` vem
 *    de `GET /api/Impressao/{id}/html` e vai para dentro de um `iframe` por
 *    `srcdoc`. Quem manda no tamanho do papel é o servidor, e o documento é
 *    completo e autocontido de propósito - o iframe não carrega folha de estilo
 *    externa nem repete a autenticação. Por isso `fetch` com cabeçalho em vez
 *    de um `src` com URL: a requisição de um `src` não levaria token, e a
 *    etiqueta tem endereço de cliente e telefone da loja.
 *
 * 2. **A pré-visualização na tela é desenho, não fonte da verdade.** As barras
 *    vêm de `simbolosCodigoBarras`, que o servidor mediu. A tela converte
 *    larguras em coordenadas e não calcula Code 128 - se calculasse, haveria duas
 *    implementações do algoritmo e a errada seria a que o conferente biparia.
 *
 * A tela não afirma que a etiqueta saiu. `confirmarImpressao` é uma declaração
 * do operador e é rotulada como tal: o sistema não tem como saber se o papel
 * saiu do rolo.
 */
export default function EtiquetaImpressao({ trabalhoId, onVoltar, onAtualizado }: Props) {
  const [conteudo, setConteudo] = useState<ConteudoEtiqueta | null>(null);
  const [modelo, setModelo] = useState<DimensaoEtiqueta | null>(null);
  const [trabalho, setTrabalho] = useState<TrabalhoImpressao | null>(null);
  const [html, setHtml] = useState<string | null>(null);

  const [carregando, setCarregando] = useState(true);
  const [carregandoHtml, setCarregandoHtml] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [imprimiu, setImprimiu] = useState(false);

  const frame = useRef<HTMLIFrameElement>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setCarregandoHtml(true);
    setErro(null);
    setImprimiu(false);

    try {
      const [detalhe, documento] = await Promise.all([
        impressaoService.getConteudo(trabalhoId),
        impressaoService.htmlDaEtiqueta(trabalhoId),
      ]);

      setConteudo(detalhe.conteudo);
      setModelo(detalhe.modelo);
      setTrabalho(detalhe.trabalho);
      setHtml(documento);
    } catch (falha) {
      // Item apagado do cadastro é 500 com `situacao`: a etiqueta foi emitida
      // quando o produto existia, e agora não tem o que dizer. A mensagem
      // original do servidor é a mais honesta, e o motivo fica visível.
      setErro(
        falha instanceof ErroImpressao
          ? falha.message
          : 'Não foi possível carregar a etiqueta.'
      );
      setConteudo(null);
      setModelo(null);
      setHtml(null);
    } finally {
      setCarregando(false);
      setCarregandoHtml(false);
    }
  }, [trabalhoId]);

  useEffect(() => { carregar(); }, [carregar]);

  const imprimir = () => {
    const janela = frame.current?.contentWindow;
    if (!janela) return;
    // O `print` é do iframe, e não da tela: o documento do iframe é o que tem o
    // `@page { size: }` e a folha de estilo de impressão. Chamar o `print` da
    // janela principal imprimiria a fila inteira junto.
    janela.focus();
    janela.print();
  };

  const declararImpressao = async () => {
    if (!trabalho || trabalho.status === 'Impresso') return;
    setConfirmando(true);
    try {
      const atualizado = await impressaoService.confirmarImpressao(trabalho.id);
      setTrabalho(atualizado);
      setImprimiu(true);
      onAtualizado?.(atualizado);
    } catch (falha) {
      setErro(
        falha instanceof ErroImpressao
          ? falha.message
          : 'Não foi possível registrar a impressão.'
      );
    } finally {
      setConfirmando(false);
    }
  };

  const jaImpresso = trabalho?.status === 'Impresso';
  const cancelado = trabalho?.status === 'Cancelado';
  const barras = posicionarModulos(conteudo?.simbolosCodigoBarras);
  const caixa = viewBoxDoCodigoBarras(barras);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        {onVoltar && (
          <button
            onClick={onVoltar}
            className="p-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 transition-colors"
            aria-label="Voltar"
          >
            <ArrowLeft size={20} />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-serif font-bold text-gray-900">
            {modelo ? modelo.nome : 'Etiqueta'}
          </h1>
          {modelo && (
            <p className="text-gray-500 mt-1">
              {modelo.larguraMm}×{modelo.alturaMm}mm · {modelo.dpi}dpi ·{' '}
              {modelo.caracteresPorLinha} colunas × {modelo.linhasPorEtiqueta} linhas
              {trabalho ? ` · trabalho #${trabalho.id}` : ''}
            </p>
          )}
        </div>
        {trabalho && (
          <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-gray-100 text-gray-700">
            {trabalho.status}
            {trabalho.reimpressao ? ' · reimpressão' : ''}
          </span>
        )}
      </div>

      {carregando ? (
        <div className="flex items-center justify-center py-16 text-gray-400 text-sm gap-2">
          <Loader2 size={18} className="animate-spin" /> Carregando etiqueta...
        </div>
      ) : erro ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center py-16 px-6 text-center gap-3"
        >
          <XCircle size={32} className="text-red-400" />
          <p className="text-sm text-gray-600">{erro}</p>
          <button
            onClick={carregar}
            className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold hover:bg-gray-200 transition-colors"
          >
            Tentar de novo
          </button>
        </div>
      ) : (
        <>
          {/* Avisos do servidor. Texto que não coube é um problema do pedido,
              não da tela, e a tela mostra o que o servidor mediu. */}
          {conteudo && (conteudo.avisos.length > 0 || conteudo.problemas > 0) && (
            <div
              role="alert"
              className="flex items-start gap-2 text-sm px-4 py-3 rounded-xl bg-amber-50 text-amber-900"
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <div className="space-y-1">
                {conteudo.avisos.map((aviso, i) => (
                  <p key={i}>{aviso}</p>
                ))}
                {conteudo.problemas > 0 && (
                  <p className="font-semibold">
                    {conteudo.problemas} problema(s) na montagem desta
                    etiqueta. O motivo de cada um está acima — e nem todo
                    problema é texto que não coube: produto fora do cadastro e
                    endereço incompleto contam aqui do mesmo jeito.
                  </p>
                )}
              </div>
            </div>
          )}

          {conteudo && !conteudo.codigoBarrasCodificavel && (
            <div
              role="alert"
              className="flex items-start gap-2 text-sm px-4 py-3 rounded-xl bg-red-50 text-red-800"
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <p>
                O código deste item não cabe no Code 128-B, que é o conjunto que
                o leitor entende. A etiqueta sai com o código escrito e sem barras.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* O que sai da impressora. */}
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-gray-600">Documento de impressão</h2>
              {carregandoHtml ? (
                <div className="flex items-center justify-center h-64 bg-white rounded-2xl ring-1 ring-gray-100 text-gray-400 text-sm">
                  Preparando documento...
                </div>
              ) : (
                <iframe
                  ref={frame}
                  title="Etiqueta"
                  srcDoc={html ?? ''}
                  className="w-full h-72 bg-white rounded-2xl ring-1 ring-gray-100"
                />
              )}
            </div>

            {/* Pré-visualização para o operador conferir antes de gastar papel. */}
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-gray-600">Pré-visualização</h2>
              <div className="bg-white rounded-2xl ring-1 ring-gray-100 p-5 space-y-2">
                {conteudo?.linhas.map((linha, i) =>
                  linha.papel === 'Separador' ? (
                    <div key={i} className="border-t border-gray-200 my-2" />
                  ) : (
                    <p
                      key={i}
                      className={
                        linha.papel === 'Titulo'
                          ? 'text-xs font-bold text-gray-700'
                          : linha.papel === 'Destaque'
                            ? 'text-base font-bold text-gray-900'
                            : 'text-sm text-gray-700 font-mono whitespace-pre-wrap'
                      }
                    >
                      {linha.texto}
                    </p>
                  )
                )}

                {barras.length > 0 && (
                  <svg
                    viewBox={`0 0 ${caixa.largura} ${caixa.altura}`}
                    className="w-full"
                    style={{ height: 56 }}
                    preserveAspectRatio="none"
                    role="img"
                    aria-label={`Código de barras ${conteudo?.codigoBarras ?? ''}`}
                  >
                    {barras.map((faixa, i) =>
                      faixa.barra ? (
                        <rect
                          key={i}
                          x={faixa.inicio}
                          y={0}
                          width={faixa.largura}
                          height={caixa.altura}
                          fill="#000"
                        />
                      ) : null
                    )}
                  </svg>
                )}

                {conteudo?.codigoBarras && (
                  <p className="text-center font-mono text-xs text-gray-500">
                    {conteudo.codigoBarras}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={imprimir}
              disabled={!html || cancelado}
              className={`flex-1 py-4 rounded-2xl text-sm font-bold tracking-wide transition-all flex items-center justify-center gap-2 ${
                html && !cancelado
                  ? 'bg-primary text-white hover:bg-primary shadow-lg shadow-black/10'
                  : 'bg-gray-100 text-gray-400 cursor-not-allowed'
              }`}
            >
              <Printer size={18} /> Imprimir
            </button>
            <button
              onClick={declararImpressao}
              disabled={!trabalho || jaImpresso || cancelado || confirmando}
              className={`flex-1 py-4 rounded-2xl text-sm font-bold tracking-wide transition-all flex items-center justify-center gap-2 ${
                trabalho && !jaImpresso && !cancelado && !confirmando
                  ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  : 'bg-gray-100 text-gray-400 cursor-not-allowed'
              }`}
            >
              {jaImpresso ? <CheckCircle2 size={18} /> : null}
              {jaImpresso
                ? 'Impressão registrada'
                : confirmando
                  ? 'Registrando...'
                  : 'Já saiu o papel'}
            </button>
          </div>

          {/* A tela não mente sobre o que sabe. "Imprimir" abre a caixa de
              diálogo do navegador, e o sistema não tem como saber se o papel
              saiu do rolo: quem sabe é quem opera. */}
          <p className="text-xs text-gray-400 text-center">
            Imprimir abre a caixa de diálogo do navegador. "Já saiu o papel" é a
            declaração do operador - o sistema não tem como ler a impressora.
            {jaImpresso && trabalho?.concluidoEm && ` Registrado em ${trabalho.concluidoEm}.`}
          </p>

          {imprimiu && (
            <p className="text-center text-xs text-emerald-700">
              Registro salvo. Para imprimir de novo, use reimpressão na fila - ela
              guarda o motivo.
            </p>
          )}
        </>
      )}
    </div>
  );
}

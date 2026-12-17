import { alerta } from '../store/alertaStore';
import { useState, useEffect } from 'react';
import { Settings, Users, Shield, Palette, Plus, Edit3, Trash2, X, Check, Save, Bell, Bot, Clock, Lock, Building2, Store, LayoutGrid, ShoppingCart, UploadCloud, Loader2, ImageIcon, Eye, Menu, SlidersHorizontal, User, ChevronLeft, ChevronDown, Search, ExternalLink, Route, Truck, Mail, MessageSquare, Package, CheckSquare, Scale, MapPin, Printer, CreditCard, KeyRound } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useUiStore } from '../store/uiStore';
import { useSistemaStore, FONTES_ECOMMERCE, DESIGNS_ECOMMERCE, coresWild, TIPOS_EMPRESA, PRESET_TIPO_EMPRESA, UFS, CONFIG_PADRAO, type FaixaFrete, type RegiaoFrete } from '../store/sistemaStore';
import { tenantHeaders, authHeaders, getSlug } from '../services/tenantSetup';
import { mascaraCep, buscarCep } from '../services/cep';
import { CORES_GRADE } from '../services/cores';
import { midiaUrl, logoFocusPorFundo } from '../utils/imageUrl';
import { parseLinktreeAparencia, LINKTREE_APARENCIA_PADRAO, type LinktreeAparencia } from '../types/linktree';
import SearchModal from '../components/SearchModal';
import ColorPicker from '../components/ColorPicker';
import BannersAdmin from '../components/BannersAdmin';
import EditorLinktree from '../components/EditorLinktree';
import ConfiguracoesBots from './ConfiguracoesBots';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api';

interface EmpresaVinculo {
  id: number;
  nomeEmpresa: string;
  slug: string;
}

interface Usuario {
  id: number;
  nome: string;
  usuarioLogin: string;
  setores: string[];
  perfil: string;
  ativo: boolean;
  empresas?: EmpresaVinculo[];
}

function mascaraCnpj(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 14);
  return d
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

// --- Campos da etiqueta -------------------------------------------------
//
// Cada chave abaixo é lida pelo servidor em EtiquetaCampoConfig.FromJson
// (Services/Etiquetas), que é o que decide o que sai no papel. Por isso o
// nome da chave não pode ser "melhorado" aqui: renomear uma delas vira um
// checkbox que não desliga nada, porque quem lê o JSON gravado é o backend.
type FlagsExpedicao = {
  mostrarPedido: boolean;
  mostrarEndereco: boolean;
  mostrarTelefone: boolean;
  mostrarPeso: boolean;
  mostrarValor: boolean;
};

type FlagsProduto = {
  mostrarPedido: boolean;
  mostrarNome: boolean;
  mostrarCodigo: boolean;
  mostrarCodigoBarras: boolean;
  mostrarPreco: boolean;
  mostrarPeso: boolean;
  mostrarMarca: boolean;
};

const FLAGS_EXPEDICAO_PADRAO: FlagsExpedicao = {
  mostrarPedido: true,
  mostrarEndereco: true,
  mostrarTelefone: true,
  mostrarPeso: true,
  mostrarValor: true,
};

const FLAGS_PRODUTO_PADRAO: FlagsProduto = {
  mostrarPedido: true,
  mostrarNome: true,
  mostrarCodigo: true,
  mostrarCodigoBarras: true,
  mostrarPreco: true,
  mostrarPeso: true,
  mostrarMarca: true,
};

const ROTULOS_EXPEDICAO: Record<keyof FlagsExpedicao, { rotulo: string; ajuda: string }> = {
  mostrarPedido: {
    rotulo: 'Cabeçalho e número do pedido',
    ajuda: 'Título "EXPEDIÇÃO" e a linha "PEDIDO #".',
  },
  mostrarEndereco: {
    rotulo: 'Destinatário e endereço',
    ajuda: 'Nome de quem pediu, rua com número, bairro, cidade/UF e CEP — tudo como estava no pedido.',
  },
  mostrarTelefone: {
    rotulo: 'Telefone de quem pediu',
    ajuda: 'Linha "TEL:", para confirmar antes de sair.',
  },
  mostrarPeso: {
    rotulo: 'Peso total',
    ajuda: 'Linha "PESO:" com a soma do pedido.',
  },
  mostrarValor: {
    rotulo: 'Itens e valor',
    ajuda: 'Linha "ITENS:" com a contagem e o total do pedido.',
  },
};

const ROTULOS_PRODUTO: Record<keyof FlagsProduto, { rotulo: string; ajuda: string }> = {
  mostrarPedido: {
    rotulo: 'Cabeçalho e número do pedido',
    ajuda: 'Título "PRODUTO" e a linha "PEDIDO #". Sem isso, papel solto não se identifica.',
  },
  mostrarNome: {
    rotulo: 'Nome do produto',
    ajuda: 'O nome como está no cadastro hoje — muda junto com a ficha do produto.',
  },
  mostrarCodigo: {
    rotulo: 'Número do código',
    ajuda: 'O código impresso como texto, legível sem leitor.',
  },
  mostrarCodigoBarras: {
    rotulo: 'Código de barras',
    ajuda: 'As barras que o leitor bipa. Pode sair sozinhas, sem o número embaixo.',
  },
  mostrarPreco: {
    rotulo: 'Quantidade e valor',
    ajuda: 'Linha "QTD:" com a quantidade comprada e o subtotal.',
  },
  mostrarPeso: {
    rotulo: 'Peso',
    ajuda: 'Linha "PESO:" da quantidade comprada.',
  },
  mostrarMarca: {
    rotulo: 'Marca',
    ajuda: 'Linha "MARCA:" — só aparece se o produto tiver marca cadastrada.',
  },
};

/**
 * Lê o JSON gravado e devolve as flags com o mesmo padrão do servidor: tudo
 * ligado.
 *
 * Chave ausente ou string corrompida cai em "mostrar tudo", que é exatamente o
 * que o EtiquetaCampoConfig.FromJson faz no backend. Os dois lados precisam
 * cair no mesmo lugar, senão a tela mostra desligado o que a etiqueta imprime.
 */
function lerFlags<T extends Record<string, boolean>>(json: string | null | undefined, padrao: T): T {
  // Trabalha como Record<string, boolean>: o tipo genérico guardaria a chave,
  // mas o JSON vindo de fora é texto, e é texto que se lê.
  const saida: Record<string, boolean> = { ...padrao };
  if (!json || !json.trim()) return saida as T;

  try {
    const dados = JSON.parse(json) as Record<string, unknown>;
    if (dados && typeof dados === 'object') {
      for (const chave of Object.keys(saida)) {
        const valor = dados[chave];
        if (typeof valor === 'boolean') saida[chave] = valor;
      }
    }
  } catch {
    // JSON inválido: mantém o padrão, como faz o servidor.
  }

  return saida as T;
}

/**
 * Categorias de setor como string "A;B;C": remove vazios, espaços sobrando e
 * repetidas - o mesmo formato que o servidor normaliza e devolve.
 */
function normalizarCategorias(texto: string): string | null {
  const itens = [...new Set(texto.split(';').map(c => c.trim()).filter(Boolean))];
  return itens.length ? itens.join(';') : null;
}

function SeletorCor({
  valor,
  onChange,
  valorPadrao,
}: {
  valor: string;
  onChange: (valor: string) => void;
  valorPadrao?: string;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 w-fit">
      {CORES_GRADE.map(({ cor, nome }) => (
        <button
          key={cor}
          onClick={() => onChange(cor)}
          className={`w-9 h-9 rounded-xl transition-all hover:scale-110 ${valor === cor ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : ''}`}
          style={{ backgroundColor: cor }}
          title={nome}
        />
      ))}
      <ColorPicker
        valor={valorPadrao ?? valor}
        onChange={onChange}
        titulo="Cor personalizada"
      />
    </div>
  );
}

function PreviewLoja({
  tituloHero,
  subtextoHero,
  exibirNomeAbaixoLogo,
  tipoMenu,
  tipoCarrinho,
  nomeEmpresa,
}: {
  tituloHero: string;
  subtextoHero: string;
  exibirNomeAbaixoLogo: boolean;
  tipoMenu: string;
  tipoCarrinho: string;
  nomeEmpresa: string;
}) {
  const nav = (() => {
    if (tipoMenu === 'hamburguer') return 'hamburguer';
    if (tipoMenu === 'lateral') return 'lateral';
    return 'dock';
  })();
  const carrinho = tipoCarrinho === 'drawer' ? 'drawer' : 'pagina';

  return (
    <div className="space-y-4">
      {/* Navegador */}
      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center gap-1.5 px-3 py-2 bg-gray-100 border-b border-gray-200">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-green-400" />
          <span className="ml-2 flex-1 max-w-[140px] h-3 rounded bg-gray-200" />
        </div>

        <div className="relative p-3">
          {/* Nav da loja */}
          <div className="flex items-center justify-between gap-2 pb-3">
            {nav === 'dock' ? (
              <div className="flex items-center gap-2">
                <span className="h-7 w-7 rounded-full border-2 border-gray-300 flex items-center justify-center"><SlidersHorizontal size={13} className="text-gray-400" /></span>
                <span className="h-6 w-28 rounded-full bg-gray-200" />
              </div>
            ) : nav === 'hamburguer' ? (
              <span className="h-7 w-7 rounded-full border-2 border-gray-300 flex items-center justify-center"><Menu size={13} className="text-gray-400" /></span>
            ) : (
              <span className="hidden md:block" />
            )}
            <span className="h-3 w-24 rounded bg-gray-300 mx-1" />
            <div className="flex items-center gap-1.5">
              {nav === 'dock' && (
                <>
                  <span className="h-6 w-6 rounded-full border-2 border-gray-300 flex items-center justify-center"><User size={13} className="text-gray-400" /></span>
                  <span className="relative h-6 w-6 rounded-full bg-gray-900 flex items-center justify-center">
                    <ShoppingCart size={13} className="text-white" />
                    <span className="absolute -top-1 -right-1 h-3.5 min-w-3.5 px-0.5 rounded-full bg-primary text-white text-[7px] font-bold flex items-center justify-center">2</span>
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Sidebar lateral recolhida/expandida */}
          {nav === 'lateral' && (
            <div className="absolute left-3 top-14 bottom-3 w-44 rounded-xl border-2 border-gray-200 bg-white shadow-sm p-2 flex flex-col gap-1.5">
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="h-2 w-20 rounded bg-gray-400" />
                <span className="h-5 w-5 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center"><ChevronLeft size={12} className="text-gray-400" /></span>
              </div>
              <span className="h-6 w-full rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center gap-1"><Search size={11} className="text-gray-400" /> <span className="h-1.5 w-14 rounded bg-gray-300" /></span>
              <span className="h-5 w-full rounded-lg bg-gray-100 flex items-center justify-center"><SlidersHorizontal size={12} className="text-gray-400" /></span>
              <span className="h-5 w-full rounded-lg bg-gray-100 flex items-center justify-center gap-1.5">
                <span className="h-3 w-3 rounded-full bg-gray-300" />
                <span className="h-1.5 w-8 rounded bg-gray-300" />
              </span>
              <span className="mt-auto h-5 w-full rounded-lg bg-gray-100 flex items-center justify-center gap-1.5"><User size={12} className="text-gray-400" /> <span className="h-1.5 w-10 rounded bg-gray-300" /></span>
              <span className="relative h-5 w-full rounded-lg bg-gray-100 flex items-center justify-center gap-1.5">
                <ShoppingCart size={12} className="text-gray-400" /> <span className="h-1.5 w-10 rounded bg-gray-300" />
                <span className="absolute top-0.5 right-1.5 h-3.5 min-w-3.5 px-0.5 rounded-full bg-primary text-white text-[7px] font-bold flex items-center justify-center">2</span>
              </span>
            </div>
          )}

          {/* Hero */}
          <div className="rounded-xl bg-gray-100 border border-gray-200 p-3 h-40 relative overflow-hidden">
            <div className="flex flex-col items-start justify-end h-full gap-1.5">
              <span className="h-6 w-12 rounded bg-gray-300" />
              {exibirNomeAbaixoLogo && (
                <span className="h-2 w-14 rounded bg-gray-400" />
              )}
              <span className="h-3 w-40 rounded bg-gray-400" />
              <span className="h-2 w-28 rounded bg-gray-300" />
              <span className="h-5 w-16 rounded-full bg-gray-800 mt-1" />
            </div>
          </div>

          {/* Conteúdo / grid */}
          <div className="pt-3">
            <span className="block h-3 w-24 rounded bg-gray-300 mb-2" />
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="rounded-lg border border-gray-200 p-1.5 bg-white">
                  <div className="aspect-square rounded bg-gray-100" />
                  <div className="h-1.5 w-3/4 rounded bg-gray-300 mt-1" />
                  <div className="h-1.5 w-1/2 rounded bg-gray-200 mt-1" />
                </div>
              ))}
            </div>
          </div>

          {/* Drawer de carrinho */}
          {carrinho === 'drawer' && (
            <div className="absolute right-0 top-14 bottom-0 w-24 rounded-l-xl border border-gray-200 bg-white shadow-md p-2 flex flex-col gap-1.5">
              <span className="h-2 w-12 rounded bg-gray-300" />
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <span className="h-6 w-6 rounded bg-gray-100 border border-gray-200" />
                  <span className="h-1.5 flex-1 rounded bg-gray-200" />
                </div>
              ))}
              <span className="mt-auto h-5 w-full rounded-full bg-gray-800" />
            </div>
          )}
        </div>
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap gap-2 text-[11px]">
        <span className="px-2.5 py-1 rounded-full bg-white border border-gray-200 text-gray-600 flex items-center gap-1">
          <Menu size={11} /> {nav === 'dock' ? 'Dock no topo' : nav === 'hamburguer' ? 'Hambúrguer' : 'Lateral recolhido'}
        </span>
        <span className="px-2.5 py-1 rounded-full bg-white border border-gray-200 text-gray-600 flex items-center gap-1">
          <ShoppingCart size={11} /> {carrinho === 'drawer' ? 'Carrinho drawer' : 'Carrinho página'}
        </span>
        <span className="px-2.5 py-1 rounded-full bg-white border border-gray-200 text-gray-600 flex items-center gap-1">
          <Eye size={11} /> {exibirNomeAbaixoLogo ? 'Nome abaixo da logo' : 'Sem nome na logo'}
        </span>
      </div>
      <p className="text-[11px] text-gray-400 italic truncate">
        {nomeEmpresa || 'Sua Empresa'} · {tituloHero || 'Título da loja'} · {subtextoHero || 'Subtexto'}
      </p>
    </div>
  );
}

export default function Configuracoes() {  const { role, senhaMestreVerificada, setSenhaMestreVerificada } = useAuthStore();
  const { setModalAberto } = useUiStore();
  const [activeTab, setActiveTab] = useState<'usuarios' | 'permissoes' | 'sistema' | 'etiquetas'>(getSlug() === 'focus' ? 'sistema' : 'usuarios');
  const [sistemaTab, setSistemaTab] = useState<'empresa' | 'loja' | 'aparencia' | 'banners' | 'bots' | 'notificacoes' | 'regras' | 'email' | 'carrinho' | 'pagamentos' | 'cadastros'>('empresa');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState<Usuario | null>(null);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [buscaUsuario, setBuscaUsuario] = useState('');
  const [empresasGrupo, setEmpresasGrupo] = useState<EmpresaVinculo[]>([]);
  const [loading, setLoading] = useState(false);

  const [formNovoUsuario, setFormNovoUsuario] = useState({ nome: '', usuarioLogin: '', senha: '', perfil: 'Comum', setores: [] as string[], empresas: [] as number[] });
  const [setoresConfig] = useState({ maxPorUsuario: 2, timeoutSessao: 480 });
  const [notificacoes, setNotificacoes] = useState({ email: true, push: true, pedido: false });
  const [corPrincipal, setCorPrincipal] = useState('#5500b2');
  const [corSecundaria, setCorSecundaria] = useState('#f97316');
  const [corFonte, setCorFonte] = useState('');
  const [fonte, setFonte] = useState('classica');
  const [designEcommerce, setDesignEcommerce] = useState('claro');
  const [corSalva, setCorSalva] = useState(false);

  const configSistema = useSistemaStore((state) => state.config);
  const cartaoDisponivel = useSistemaStore((state) => state.cartaoDisponivel);
  const carregada = useSistemaStore((state) => state.carregada);
  const carregarConfigSistema = useSistemaStore((state) => state.carregar);
  const atualizarConfig = useSistemaStore((state) => state.atualizar);
  const salvarConfig = useSistemaStore((state) => state.salvar);
  const salvarFaixasFrete = useSistemaStore((state) => state.salvarFaixasFrete);
  const salvarRegioesFrete = useSistemaStore((state) => state.salvarRegioesFrete);
  const [formEmpresa, setFormEmpresa] = useState({ nomeEmpresa: '', cnpj: '', slogan: '', endereco: '', cep: '', logradouro: '', numero: '', bairro: '', cidade: '', estado: '', logoUrl: '', telefone: '', videoUrl: '', tituloHero: '', subtextoHero: '', exibirNomeAbaixoLogo: true, logoEhLogotipo: false, tipoMenu: 'dock', tipoCarrinho: 'pagina', linksBio: '', redirecionamentos: '', heroImagemTipo: 'produto', mascoteUrl: '', freteAtivo: false });
  const [linktreeAparencia, setLinktreeAparencia] = useState<LinktreeAparencia>(LINKTREE_APARENCIA_PADRAO);
  const [faixasFrete, setFaixasFrete] = useState<FaixaFrete[]>([]);
  const [regioesFrete, setRegioesFrete] = useState<RegiaoFrete[]>([]);
  const [enviandoLogo, setEnviandoLogo] = useState(false);
  const [enviandoVideo, setEnviandoVideo] = useState(false);
  const [erroMidia, setErroMidia] = useState('');
  const [enviandoMascote, setEnviandoMascote] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [salvandoConfig, setSalvandoConfig] = useState(false);
  const [smtpForm, setSmtpForm] = useState({ smtpHost: '', smtpPort: 587, smtpUsuario: '', smtpSenha: '', smtpNomeRemetente: '', smtpEmailRemetente: '', smtpUsarSsl: true, emailNotificacoesAtivo: false });
  const [carrinhoForm, setCarrinhoForm] = useState({ carrinhoLembreteAtivo: false, carrinhoLembreteMinutos: 30, carrinhoLembreteRepetir: 1, carrinhoLembreteIntervaloRepeticao: 120, carrinhoLembreteCanal: 'email', evolutionApiUrl: '', evolutionApiInstance: '', evolutionApiSsl: true });
  const [fluxoOperacional, setFluxoOperacional] = useState({ tipoEmpresa: 'distribuidora', separacaoAtiva: true, conferenciaAtiva: true, entregaTerceirizada: false, usarRotas: true, usarPeso: true });
  const [prospeccaoForm, setProspeccaoForm] = useState({ googleMapsApiKey: '' });
  // Formulário da sub-aba "Etiquetas e Impressoras". As flags ficam como
  // objeto enquanto se edita; só viram JSON no momento de salvar, porque é
  // string que a API guarda e é string que o servidor lê.
  const [etiquetaForm, setEtiquetaForm] = useState({
    expedicao: FLAGS_EXPEDICAO_PADRAO,
    produto: FLAGS_PRODUTO_PADRAO,
    impressoraExpedicao: '',
    impressoraProduto: '',
    impressaoFormatoPadrao: 'html',
  });
  // Modelos de etiqueta (geometria do rolo): CRUD em /Impressao/modelos.
  const [modelosEtiqueta, setModelosEtiqueta] = useState<any[]>([]);
  const [carregandoModelos, setCarregandoModelos] = useState(false);
  const [modeloEditando, setModeloEditando] = useState<{ id: number; nome: string; tipo: string; larguraMm: number; alturaMm: number; margemMm: number; alturaLinhaMm: number; tamanhoFonteMm: number; dpi: number; ativo: boolean; padrao: boolean } | null>(null);
  // Formulário da sub-aba "Pagamentos". Só dois campos de propósito: o que
  // decide se a loja pode receber cartão por um só lugar (o Access Token
  // do servidor) não é editável aqui, e fingir que seria - num campo de
  // senha, por exemplo - daria ao operador um controle que não faz efeito.
  const [pagamentoForm, setPagamentoForm] = useState({
    pagamentoCartaoAtivo: false,
    mercadoPagoPublicKey: '',
    mercadoPagoAccessToken: '',
  });
  // Meios de pagamento personalizados
  const [meiosPagamento, setMeiosPagamento] = useState<Array<{
    id: number;
    nome: string;
    tipo: string;
    permiteParcelamento: boolean;
    parcelasMaximas: number;
    taxaPercentual: number;
    taxaFixa: number;
    ativo: boolean;
    ordem: number;
    configExtras?: string;
  }>>([]);
  const [meioEditando, setMeioEditando] = useState<typeof meiosPagamento[0] | null>(null);
  // Setores de usuários - CRUD direto em /Setores. É a mesma lista que o
  // formulário de usuário usa para atribuir setores.
  const [setoresCadastro, setSetoresCadastro] = useState<Array<{ id: number; nome: string; categorias?: string | null }>>([]);
  const [carregandoSetores, setCarregandoSetores] = useState(false);
  const [setorEditando, setSetorEditando] = useState<{ id: number; nome: string; categorias: string } | null>(null);
  // Unidades de medida do catálogo (kg, g, un...) - CRUD em /UnidadesMedida.
  const [unidadesMedida, setUnidadesMedida] = useState<Array<{ id: number; nome: string; sigla: string; ativo: boolean; ordem: number }>>([]);
  const [carregandoUnidades, setCarregandoUnidades] = useState(false);
  const [unidadeEditando, setUnidadeEditando] = useState<{ id: number; nome: string; sigla: string; ativo: boolean; ordem: number } | null>(null);
  // Erros que o servidor devolveu ao recusar a página de links. A regra de
  // endereço mora no servidor de propósito — reescrevê-la aqui criaria duas
  // listas que divergem no primeiro ajuste de um lado só — então o papel do
  // editor é mostrar o que veio de lá, com o número do link que o problema é.
  const [errosLinktree, setErrosLinktree] = useState<string[]>([]);

  useEffect(() => {
    if (carregada) {
      setCorPrincipal(configSistema.corPrincipal);
      setCorSecundaria(configSistema.corSecundaria);
      setCorFonte(configSistema.corFonte);
      setFonte(configSistema.fonte);
      setDesignEcommerce(DESIGNS_ECOMMERCE[configSistema.designEcommerce] ? configSistema.designEcommerce : 'claro');
      setLinktreeAparencia(parseLinktreeAparencia(configSistema.linktreeAparencia));
      setFormEmpresa({
        nomeEmpresa: configSistema.nomeEmpresa,
        cnpj: configSistema.cnpj,
        slogan: configSistema.slogan,
        endereco: configSistema.endereco,
        cep: configSistema.cep,
        logradouro: configSistema.logradouro,
        numero: configSistema.numero,
        bairro: configSistema.bairro,
        cidade: configSistema.cidade,
        estado: configSistema.estado,
        logoUrl: configSistema.logoUrl,
        telefone: configSistema.telefone ?? '',
        videoUrl: configSistema.videoUrl ?? '',
        tituloHero: configSistema.tituloHero,
        subtextoHero: configSistema.subtextoHero,
        exibirNomeAbaixoLogo: configSistema.exibirNomeAbaixoLogo,
        logoEhLogotipo: configSistema.logoEhLogotipo ?? false,
        tipoMenu: configSistema.tipoMenu,
        tipoCarrinho: configSistema.tipoCarrinho,
        linksBio: configSistema.linksBio ?? '',
        redirecionamentos: configSistema.redirecionamentos ?? '',
        heroImagemTipo: configSistema.heroImagemTipo || 'produto',
        mascoteUrl: configSistema.mascoteUrl || '',
        freteAtivo: configSistema.freteAtivo ?? false,
      });
      setFaixasFrete(configSistema.faixasFrete ?? []);
      setRegioesFrete(configSistema.regioesFrete ?? []);
      setSmtpForm({
        smtpHost: configSistema.smtpHost ?? '',
        smtpPort: configSistema.smtpPort ?? 587,
        smtpUsuario: configSistema.smtpUsuario ?? '',
        smtpSenha: configSistema.smtpSenha ?? '',
        smtpNomeRemetente: configSistema.smtpNomeRemetente ?? '',
        smtpEmailRemetente: configSistema.smtpEmailRemetente ?? '',
        smtpUsarSsl: configSistema.smtpUsarSsl ?? true,
        emailNotificacoesAtivo: configSistema.emailNotificacoesAtivo ?? false,
      });
      setCarrinhoForm({
        carrinhoLembreteAtivo: configSistema.carrinhoLembreteAtivo ?? false,
        carrinhoLembreteMinutos: configSistema.carrinhoLembreteMinutos ?? 30,
        carrinhoLembreteRepetir: configSistema.carrinhoLembreteRepetir ?? 1,
        carrinhoLembreteIntervaloRepeticao: configSistema.carrinhoLembreteIntervaloRepeticao ?? 120,
        carrinhoLembreteCanal: configSistema.carrinhoLembreteCanal ?? 'email',
        evolutionApiUrl: configSistema.evolutionApiUrl ?? '',
        evolutionApiInstance: configSistema.evolutionApiInstance ?? '',
        evolutionApiSsl: configSistema.evolutionApiSsl ?? true,
      });
      setFluxoOperacional({
        tipoEmpresa: configSistema.tipoEmpresa || 'distribuidora',
        separacaoAtiva: configSistema.separacaoAtiva ?? true,
        conferenciaAtiva: configSistema.conferenciaAtiva ?? true,
        entregaTerceirizada: configSistema.entregaTerceirizada ?? false,
        usarRotas: configSistema.usarRotas ?? true,
        usarPeso: configSistema.usarPeso ?? true,
      });
      setProspeccaoForm({
        googleMapsApiKey: configSistema.googleMapsApiKey ?? '',
      });
      setEtiquetaForm({
        expedicao: lerFlags(configSistema.etiquetaExpedicaoCampos, FLAGS_EXPEDICAO_PADRAO),
        produto: lerFlags(configSistema.etiquetaProdutoCampos, FLAGS_PRODUTO_PADRAO),
        impressoraExpedicao: configSistema.impressoraExpedicao ?? '',
        impressoraProduto: configSistema.impressoraProduto ?? '',
        impressaoFormatoPadrao: configSistema.impressaoFormatoPadrao || 'html',
      });
      setPagamentoForm({
        pagamentoCartaoAtivo: configSistema.pagamentoCartaoAtivo === true,
        mercadoPagoPublicKey: configSistema.mercadoPagoPublicKey ?? '',
        mercadoPagoAccessToken: configSistema.mercadoPagoAccessToken ?? '',
      });
      // Meios de pagamento personalizados
      if (configSistema.meiosPagamento) {
        setMeiosPagamento(configSistema.meiosPagamento.map((m: any) => ({
          id: m.id,
          nome: m.nome,
          tipo: m.tipo,
          permiteParcelamento: m.permiteParcelamento,
          parcelasMaximas: m.parcelasMaximas ?? 0,
          taxaPercentual: m.taxaPercentual ?? 0,
          taxaFixa: m.taxaFixa ?? 0,
          ativo: m.ativo,
          ordem: m.ordem ?? 999,
          configExtras: m.configExtras
        })));
      }
    }
  }, [carregada, configSistema]);

  useEffect(() => {
    carregarConfigSistema();
  }, [carregarConfigSistema]);

  const [senhaMestreModal, setSenhaMestreModal] = useState(false);
  const [senhaMestreInput, setSenhaMestreInput] = useState('');
  const [senhaMestreErro, setSenhaMestreErro] = useState('');
  const [senhaMestreLoading, setSenhaMestreLoading] = useState(false);

  // A lista de setores vem do banco (aba Cadastros). O fallback fixo cobre
  // só o intervalo entre montar a tela e a resposta de /Setores.
  const SETORES_PADRAO = ['Comercial', 'Separação', 'Logística', 'Conferência', 'Entregas', 'Compras', 'Vendedor', 'Financeiro'];
  const setores = setoresCadastro.length > 0 ? setoresCadastro.map(s => s.nome) : SETORES_PADRAO;
  const perfis = ['AdminMaster', 'SuperAdmin', 'Comum'];

  const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const setoresAuth = useAuthStore((state) => state.setores);
  const temCompras = setoresAuth.some(s => normalize(s) === 'compras');

  const isAdmin = role === 'AdminMaster' || role === 'Admin';
  const podeVerSistema = role === 'AdminMaster' || role === 'SuperAdmin' || role === 'Admin' || senhaMestreVerificada;
  const acessoPermitido = isAdmin || senhaMestreVerificada || temCompras;
  const tabsDisponiveis = [
    { id: 'usuarios' as const, label: 'Usuários', icon: Users },
    { id: 'permissoes' as const, label: 'Permissões', icon: Shield },
    { id: 'sistema' as const, label: 'Sistema', icon: Palette },
    { id: 'etiquetas' as const, label: 'Etiquetas', icon: Printer },
  ].filter(tab =>
    (getSlug() !== 'focus' || tab.id === 'sistema') &&
    (tab.id !== 'sistema' && tab.id !== 'etiquetas' || podeVerSistema));

  // Ícone de cada sub-aba do painel "Sistema" — usado no chip ao lado do
  // menu de seleção, para identificar visualmente a seção ativa.
  const ICONES_SUB_ABA = {
    empresa: Building2,
    loja: Store,
    aparencia: Palette,
    banners: ImageIcon,
    notificacoes: Bell,
    regras: Clock,
    email: Mail,
    carrinho: ShoppingCart,
    bots: Bot,
    pagamentos: CreditCard,
    cadastros: LayoutGrid,
  } as const;
  const IconeSubAba = ICONES_SUB_ABA[sistemaTab];

  useEffect(() => {
    if (acessoPermitido) {
      carregarUsuarios();
      carregarEmpresasGrupo();
      carregarSetores();
      carregarUnidades();
      carregarModelosEtiqueta();
    }
  }, [acessoPermitido]);

  const carregarUnidades = async () => {
    setCarregandoUnidades(true);
    try {
      const resp = await fetch(`${API_URL}/UnidadesMedida`, { headers: { ...tenantHeaders(), ...authHeaders() } });
      if (resp.ok) setUnidadesMedida(await resp.json());
    } catch {
      setUnidadesMedida([]);
    } finally {
      setCarregandoUnidades(false);
    }
  };

  const salvarUnidade = async () => {
    if (!unidadeEditando?.nome.trim() || !unidadeEditando.sigla.trim()) return;
    const { id, ...dto } = unidadeEditando;
    try {
      const resp = await fetch(
        id === 0 ? `${API_URL}/UnidadesMedida` : `${API_URL}/UnidadesMedida/${id}`,
        {
          method: id === 0 ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
          body: JSON.stringify({ ...dto, nome: dto.nome.trim(), sigla: dto.sigla.trim() }),
        }
      );
      if (!resp.ok) {
        let motivo = 'Erro ao salvar unidade de medida';
        try { motivo = (await resp.json()).message || motivo; } catch { /* corpo vazio */ }
        alerta(motivo, 'erro');
        return;
      }
      setUnidadeEditando(null);
      await carregarUnidades();
    } catch {
      alerta('Erro ao salvar unidade de medida', 'erro');
    }
  };

  const excluirUnidade = async (id: number) => {
    if (!confirm('Excluir esta unidade de medida?')) return;
    try {
      const resp = await fetch(`${API_URL}/UnidadesMedida/${id}`, {
        method: 'DELETE',
        headers: { ...tenantHeaders(), ...authHeaders() },
      });
      if (!resp.ok) {
        alerta('Erro ao excluir unidade de medida', 'erro');
        return;
      }
      await carregarUnidades();
    } catch {
      alerta('Erro ao excluir unidade de medida', 'erro');
    }
  };

  const carregarModelosEtiqueta = async () => {
    setCarregandoModelos(true);
    try {
      const resp = await fetch(`${API_URL}/Impressao/modelos`, { headers: { ...tenantHeaders(), ...authHeaders() } });
      if (resp.ok) setModelosEtiqueta(await resp.json());
    } catch {
      setModelosEtiqueta([]);
    } finally {
      setCarregandoModelos(false);
    }
  };

  const salvarModeloEtiqueta = async () => {
    if (!modeloEditando?.nome.trim()) return;
    const { id, ...dto } = modeloEditando;
    try {
      const resp = await fetch(
        id === 0 ? `${API_URL}/Impressao/modelos` : `${API_URL}/Impressao/modelos/${id}`,
        {
          method: id === 0 ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
          body: JSON.stringify({ ...dto, nome: dto.nome.trim() }),
        }
      );
      if (!resp.ok) {
        let motivo = 'Erro ao salvar modelo de etiqueta';
        try { motivo = (await resp.json()).message || motivo; } catch { /* corpo vazio */ }
        alerta(motivo, 'erro');
        return;
      }
      setModeloEditando(null);
      await carregarModelosEtiqueta();
    } catch {
      alerta('Erro ao salvar modelo de etiqueta', 'erro');
    }
  };

  const excluirModeloEtiqueta = async (id: number) => {
    if (!confirm('Excluir este modelo de etiqueta?')) return;
    try {
      const resp = await fetch(`${API_URL}/Impressao/modelos/${id}`, {
        method: 'DELETE',
        headers: { ...tenantHeaders(), ...authHeaders() },
      });
      if (!resp.ok) {
        let motivo = 'Erro ao excluir modelo de etiqueta';
        try { motivo = (await resp.json()).message || motivo; } catch { /* corpo vazio */ }
        alerta(motivo, 'erro');
        return;
      }
      await carregarModelosEtiqueta();
    } catch {
      alerta('Erro ao excluir modelo de etiqueta', 'erro');
    }
  };

  const carregarSetores = async () => {
    setCarregandoSetores(true);
    try {
      const resp = await fetch(`${API_URL}/Setores`, { headers: { ...tenantHeaders(), ...authHeaders() } });
      if (resp.ok) setSetoresCadastro(await resp.json());
    } catch {
      setSetoresCadastro([]);
    } finally {
      setCarregandoSetores(false);
    }
  };

  const salvarSetor = async () => {
    if (!setorEditando?.nome.trim()) return;
    const dto = { nome: setorEditando.nome.trim(), categorias: normalizarCategorias(setorEditando.categorias) };
    try {
      const resp = await fetch(
        setorEditando.id === 0 ? `${API_URL}/Setores` : `${API_URL}/Setores/${setorEditando.id}`,
        {
          method: setorEditando.id === 0 ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
          body: JSON.stringify(dto),
        }
      );
      if (!resp.ok) {
        let motivo = 'Erro ao salvar setor';
        try { motivo = (await resp.json()).message || motivo; } catch { /* corpo vazio */ }
        alerta(motivo, 'erro');
        return;
      }
      setSetorEditando(null);
      await carregarSetores();
    } catch {
      alerta('Erro ao salvar setor', 'erro');
    }
  };

  /**
   * Preenche a seção ativa com os valores padrão do sistema.
   *
   * Não salva nada: o operador revisa e só então clica em Salvar
   * Configurações. Campos de identidade (nome, CNPJ, logo) ficam intactos -
   * restaurar "Focus E-shop" por cima do nome da empresa seria destrutivo.
   */
  const restaurarPadrao = () => {
    if (!confirm('Preencher esta seção com os valores padrão? Nada é salvo até clicar em Salvar Configurações.')) return;
    const p = CONFIG_PADRAO;
    switch (sistemaTab) {
      case 'empresa':
        setFormEmpresa(f => ({
          ...f,
          slogan: p.slogan,
          endereco: p.endereco,
          cep: '', logradouro: '', numero: '', bairro: '', cidade: '', estado: '',
          telefone: '',
          videoUrl: '',
          tituloHero: p.tituloHero,
          subtextoHero: p.subtextoHero,
          exibirNomeAbaixoLogo: true,
          logoEhLogotipo: false,
          tipoMenu: p.tipoMenu,
          tipoCarrinho: p.tipoCarrinho,
          linksBio: '',
          redirecionamentos: '',
          heroImagemTipo: p.heroImagemTipo,
          mascoteUrl: '',
          freteAtivo: false,
        }));
        break;
      case 'loja': {
        const preset = PRESET_TIPO_EMPRESA.distribuidora;
        setFluxoOperacional({ tipoEmpresa: 'distribuidora', ...preset });
        setProspeccaoForm({ googleMapsApiKey: '' });
        break;
      }
      case 'aparencia':
        setCorPrincipal(p.corPrincipal);
        setCorSecundaria(p.corSecundaria);
        setCorFonte(p.corFonte);
        setFonte(p.fonte);
        setDesignEcommerce(p.designEcommerce);
        setLinktreeAparencia(LINKTREE_APARENCIA_PADRAO);
        break;
      case 'notificacoes':
        setNotificacoes({ email: true, push: true, pedido: false });
        break;
      case 'email':
        setSmtpForm({ smtpHost: '', smtpPort: 587, smtpUsuario: '', smtpSenha: '', smtpNomeRemetente: '', smtpEmailRemetente: '', smtpUsarSsl: true, emailNotificacoesAtivo: false });
        break;
      case 'carrinho':
        setCarrinhoForm({ carrinhoLembreteAtivo: false, carrinhoLembreteMinutos: 30, carrinhoLembreteRepetir: 1, carrinhoLembreteIntervaloRepeticao: 120, carrinhoLembreteCanal: 'email', evolutionApiUrl: '', evolutionApiInstance: '', evolutionApiSsl: true });
        break;

      case 'pagamentos':
        setPagamentoForm({ pagamentoCartaoAtivo: false, mercadoPagoPublicKey: '', mercadoPagoAccessToken: '' });
        break;
      default:
        alerta('Esta seção não possui valores padrão para restaurar.');
    }
  };

  const excluirSetor = async (id: number) => {
    if (!confirm('Excluir este setor?')) return;
    try {
      const resp = await fetch(`${API_URL}/Setores/${id}`, {
        method: 'DELETE',
        headers: { ...tenantHeaders(), ...authHeaders() },
      });
      if (!resp.ok) {
        let motivo = 'Erro ao excluir setor';
        try { motivo = (await resp.json()).message || motivo; } catch { /* corpo vazio */ }
        alerta(motivo);
        return;
      }
      await carregarSetores();
    } catch {
      alerta('Erro ao excluir setor');
    }
  };

  const carregarEmpresasGrupo = async () => {
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/grupo`, { headers: { ...tenantHeaders(), ...authHeaders() } });
      if (resp.ok) {
        setEmpresasGrupo(await resp.json());
      }
    } catch {
      setEmpresasGrupo([]);
    }
  };

  const validarSenhaMestre = async () => {
    setSenhaMestreLoading(true);
    setSenhaMestreErro('');

    try {
      const response = await fetch(`${API_URL}/Auth/validar-senha-mestre`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders() },
        body: JSON.stringify({ senha: senhaMestreInput })
      });

      if (!response.ok) {
        setSenhaMestreErro('Senha mestre inválida.');
        setSenhaMestreLoading(false);
        return;
      }

      setSenhaMestreVerificada(true);
      setSenhaMestreModal(false);
      setModalAberto(false);
      setSenhaMestreInput('');
    } catch {
      setSenhaMestreErro('Erro de comunicação com o servidor.');
    }

    setSenhaMestreLoading(false);
  };

  const carregarUsuarios = async () => {
    try {
      const resp = await fetch(`${API_URL}/Usuarios`, { headers: { ...tenantHeaders(), ...authHeaders() } });
      if (resp.ok) {
        const data = await resp.json();
        setUsuarios(data);
      }
    } catch {
      setUsuarios([]);
    }
  };

  const toggleAtivo = async (id: number) => {
    try {
      const resp = await fetch(`${API_URL}/Usuarios/${id}/toggle-ativo`, { method: 'PUT', headers: { ...tenantHeaders(), ...authHeaders() } });
      if (resp.ok) {
        setUsuarios(usuarios.map(u => u.id === id ? { ...u, ativo: !u.ativo } : u));
      }
    } catch { /* ignora */ }
  };

  const excluirUsuario = async (id: number) => {
    if (!confirm('Tem certeza que deseja excluir este usuário?')) return;
    try {
      const resp = await fetch(`${API_URL}/Usuarios/${id}`, { method: 'DELETE', headers: { ...tenantHeaders(), ...authHeaders() } });
      if (resp.ok) {
        setUsuarios(usuarios.filter(u => u.id !== id));
      }
    } catch { /* ignora */ }
  };

  const abrirNovoUsuario = () => {
    setUsuarioEditando(null);
    setFormNovoUsuario({ nome: '', usuarioLogin: '', senha: '', perfil: 'Comum', setores: [], empresas: [] });
    setIsModalOpen(true);
    setModalAberto(true);
  };

  const abrirEdicao = (usuario: Usuario) => {
    setUsuarioEditando(usuario);
    setFormNovoUsuario({ nome: usuario.nome, usuarioLogin: usuario.usuarioLogin, senha: '', perfil: usuario.perfil, setores: [...usuario.setores], empresas: (usuario.empresas ?? []).map(e => e.id) });
    setIsModalOpen(true);
    setModalAberto(true);
  };

  const toggleEmpresaForm = (empresaId: number) => {
    if (formNovoUsuario.empresas.includes(empresaId)) {
      setFormNovoUsuario({ ...formNovoUsuario, empresas: formNovoUsuario.empresas.filter(e => e !== empresaId) });
    } else {
      setFormNovoUsuario({ ...formNovoUsuario, empresas: [...formNovoUsuario.empresas, empresaId] });
    }
  };

  const toggleSetorForm = (setor: string) => {
    if (formNovoUsuario.setores.includes(setor)) {
      setFormNovoUsuario({ ...formNovoUsuario, setores: formNovoUsuario.setores.filter(s => s !== setor) });
    } else if (formNovoUsuario.setores.length < setoresConfig.maxPorUsuario) {
      setFormNovoUsuario({ ...formNovoUsuario, setores: [...formNovoUsuario.setores, setor] });
    }
  };

  const salvarUsuario = async () => {
    if (!formNovoUsuario.nome.trim() || !formNovoUsuario.usuarioLogin.trim()) return;
    setLoading(true);

    const setoresIds = formNovoUsuario.setores.map(s => {
      const doBanco = setoresCadastro.find(x => x.nome === s);
      if (doBanco) return doBanco.id;
      // Fallback: os ids fixos antigos, na ordem da lista padrão.
      return SETORES_PADRAO.indexOf(s) + 1;
    }).filter(id => id > 0);

    try {
      if (usuarioEditando) {
        const resp = await fetch(`${API_URL}/Usuarios/${usuarioEditando.id}`, {
          method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
          body: JSON.stringify({
            nome: formNovoUsuario.nome,
            usuarioLogin: formNovoUsuario.usuarioLogin,
            senha: formNovoUsuario.senha || undefined,
            perfil: formNovoUsuario.perfil,
            ativo: true,
            setoresIds,
            empresasIds: formNovoUsuario.empresas
          })
        });
        if (resp.ok) {
          await carregarUsuarios();
        }
      } else {
        const resp = await fetch(`${API_URL}/Usuarios`, {
          method: 'POST',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
          body: JSON.stringify({
            nome: formNovoUsuario.nome,
            usuarioLogin: formNovoUsuario.usuarioLogin,
            senha: formNovoUsuario.senha,
            perfil: formNovoUsuario.perfil,
            setoresIds,
            empresasIds: formNovoUsuario.empresas
          })
        });
        if (resp.ok) {
          await carregarUsuarios();
        }
      }
    } catch { /* ignora */ }

    setLoading(false);
    setIsModalOpen(false);
    setModalAberto(false);
    setUsuarioEditando(null);
  };

  const recarregarMeiosPagamento = async () => {
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/meios-pagamento`, { headers: { ...tenantHeaders(), ...authHeaders() } });
      if (resp.ok) setMeiosPagamento(await resp.json());
    } catch { /* mantém a lista atual */ }
  };

  /**
   * Grava a lista inteira de meios de pagamento.
   *
   * O PUT do servidor substitui todos os registros (recria), então a resposta
   * é a fonte da nova lista - os ids mudam. Devolve false quando o servidor
   * recusa, para o chamador não atualizar a tela em cima de um erro.
   */
  const persistirMeiosPagamento = async (lista: typeof meiosPagamento): Promise<boolean> => {
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/meios-pagamento`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
        body: JSON.stringify(lista.map((m, i) => ({
          nome: m.nome,
          tipo: m.tipo,
          permiteParcelamento: m.permiteParcelamento,
          parcelasMaximas: m.parcelasMaximas,
          taxaPercentual: m.taxaPercentual,
          taxaFixa: m.taxaFixa,
          ativo: m.ativo,
          ordem: i,
          configExtras: m.configExtras,
        }))),
      });
      if (!resp.ok) {
        let motivo = 'Erro ao salvar meios de pagamento';
        try { motivo = (await resp.json()).message || motivo; } catch { /* corpo vazio */ }
        alerta(motivo, 'erro');
        return false;
      }
      setMeiosPagamento(await resp.json());
      return true;
    } catch {
      alerta('Erro ao salvar meios de pagamento', 'erro');
      return false;
    }
  };

  const alternarMeioAtivo = async (id: number) => {
    await persistirMeiosPagamento(meiosPagamento.map(m => m.id === id ? { ...m, ativo: !m.ativo } : m));
  };

  const excluirMeioPagamento = async (id: number) => {
    if (!confirm('Excluir este meio de pagamento?')) return;
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/meios-pagamento/${id}`, {
        method: 'DELETE',
        headers: { ...tenantHeaders(), ...authHeaders() },
      });
      if (!resp.ok) {
        let motivo = 'Erro ao excluir meio de pagamento';
        try { motivo = (await resp.json()).message || motivo; } catch { /* corpo vazio */ }
        alerta(motivo, 'erro');
        return;
      }
      setMeiosPagamento(prev => prev.filter(m => m.id !== id));
    } catch {
      alerta('Erro ao excluir meio de pagamento', 'erro');
    }
  };

  const salvarMeioPagamento = async () => {
    if (!meioEditando?.nome.trim() || !meioEditando?.tipo.trim()) return;

    if (meioEditando.id === 0) {
      // Novo: POST cria o item e a lista é recarregada do servidor.
      try {
        const resp = await fetch(`${API_URL}/Configuracoes/meios-pagamento`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
          body: JSON.stringify(meioEditando),
        });
        if (!resp.ok) {
          let motivo = 'Erro ao salvar meio de pagamento';
          try { motivo = (await resp.json()).message || motivo; } catch { /* corpo vazio */ }
          alerta(motivo, 'erro');
          return;
        }
        await recarregarMeiosPagamento();
      } catch {
        alerta('Erro ao salvar meio de pagamento', 'erro');
        return;
      }
    } else {
      // Edição: o PUT espera a lista inteira - mandar um item só fazia o
      // servidor recusar o corpo.
      const lista = meiosPagamento.map(m => m.id === meioEditando.id ? { ...meioEditando, ordem: m.ordem } : m);
      if (!(await persistirMeiosPagamento(lista))) return;
    }

    setMeioEditando(null);
  };

  const salvarConfigSistema = async () => {
    setSalvandoConfig(true);
    const { ok, erros } = await salvarConfig({
      nomeEmpresa: formEmpresa.nomeEmpresa,
      cnpj: formEmpresa.cnpj,
      slogan: formEmpresa.slogan,
      endereco: formEmpresa.endereco,
      cep: formEmpresa.cep,
      logradouro: formEmpresa.logradouro,
      numero: formEmpresa.numero,
      bairro: formEmpresa.bairro,
      cidade: formEmpresa.cidade,
      estado: formEmpresa.estado,
      logoUrl: formEmpresa.logoUrl,
      telefone: formEmpresa.telefone,
      videoUrl: formEmpresa.videoUrl,
      corPrincipal,
      corSecundaria,
      corFonte,
      fonte,
      designEcommerce,
      tituloHero: formEmpresa.tituloHero,
      subtextoHero: formEmpresa.subtextoHero,
      exibirNomeAbaixoLogo: formEmpresa.exibirNomeAbaixoLogo,
      logoEhLogotipo: formEmpresa.logoEhLogotipo,
      tipoMenu: formEmpresa.tipoMenu,
      tipoCarrinho: formEmpresa.tipoCarrinho,
      linksBio: formEmpresa.linksBio,
      redirecionamentos: formEmpresa.redirecionamentos,
      linktreeAparencia: JSON.stringify(linktreeAparencia),
      heroImagemTipo: formEmpresa.heroImagemTipo,
      mascoteUrl: formEmpresa.mascoteUrl,
      freteAtivo: formEmpresa.freteAtivo,
      ...smtpForm,
      ...carrinhoForm,
      ...fluxoOperacional,
      ...prospeccaoForm,
      // Etiquetas: os dois objetos de flags são serializados aqui, no único
      // lugar em que viram JSON. O formato é normalizado pelo servidor.
      etiquetaExpedicaoCampos: JSON.stringify(etiquetaForm.expedicao),
      etiquetaProdutoCampos: JSON.stringify(etiquetaForm.produto),
      impressoraExpedicao: etiquetaForm.impressoraExpedicao.trim(),
      impressoraProduto: etiquetaForm.impressoraProduto.trim(),
      impressaoFormatoPadrao: etiquetaForm.impressaoFormatoPadrao,
      // Pagamentos: a chave é uma linha de texto só; o interruptor é bool.
      // O servidor aceita nulo = não mexer, e aqui nunca mandamos nulo:
      // esta tela representa a vontade da loja e a sua única função é dizer
      // o que ela quer.
      pagamentoCartaoAtivo: pagamentoForm.pagamentoCartaoAtivo,
      mercadoPagoPublicKey: pagamentoForm.mercadoPagoPublicKey.trim(),
      mercadoPagoAccessToken: pagamentoForm.mercadoPagoAccessToken.trim(),
    });
    if (ok) {
      await salvarFaixasFrete(faixasFrete.filter(f => f.ateKm > 0));
      // Só linhas completas vão ao servidor: uma região sem UF não é um estado,
      // e ela ficaria no cadastro sem nunca casar com um destino.
      await salvarRegioesFrete(regioesFrete.filter(r => r.uf.trim().length === 2));
      // Salva meios de pagamento
      await fetch(`${API_URL}/Configuracoes/meios-pagamento`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
        body: JSON.stringify(meiosPagamento.map((m, i) => ({
          id: m.id === 0 ? undefined : m.id,
          nome: m.nome,
          tipo: m.tipo,
          permiteParcelamento: m.permiteParcelamento,
          parcelasMaximas: m.parcelasMaximas,
          taxaPercentual: m.taxaPercentual,
          taxaFixa: m.taxaFixa,
          ativo: m.ativo,
          ordem: i,
          configExtras: m.configExtras
        })))
      });
    }
    setSalvandoConfig(false);
    // Os motivos da recusa ficam no editor da página de links, que é onde a
    // pessoa está olhando. Eles só sobrevivem até o próximo acerto: uma
    // mensagem de erro que fica na tela depois de resolvido o problema faz a
    // tela mentir sobre o estado atual.
    setErrosLinktree(erros);
    if (ok) {
      setCorSalva(true);
      setTimeout(() => setCorSalva(false), 2000);
    }
  };

  const uploadLogo = async (file: File | undefined) => {
    if (!file) return;
    setEnviandoLogo(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const resp = await fetch(`${API_URL}/Upload/imagem`, {
        method: 'POST',
        headers: { ...tenantHeaders(), ...authHeaders() },
        body: formData,
      });
      if (resp.ok) {
        const data = await resp.json();
        setFormEmpresa(f => ({ ...f, logoUrl: data.url }));
      }
    } catch { /* ignora */ }
    setEnviandoLogo(false);
  };

  const uploadMascote = async (file: File | undefined) => {
    if (!file) return;
    setEnviandoMascote(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const resp = await fetch(`${API_URL}/Upload/imagem`, {
        method: 'POST',
        headers: { ...tenantHeaders(), ...authHeaders() },
        body: formData,
      });
      if (resp.ok) {
        const data = await resp.json();
        setFormEmpresa(f => ({ ...f, mascoteUrl: data.url }));
      }
    } catch { /* ignora */ }
    setEnviandoMascote(false);
  };

  const uploadFundo = async (file: File | undefined) => {
    if (!file) return;
    // Foto e vídeo têm listas de extensões distintas no servidor: cada endpoint
    // aceita só o que é público por link. Mandar a foto para o endpoint de vídeo
    // tomaria uma recusa — e sem isto a recusa seria silenciosa.
    const ehVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name);
    setErroMidia('');
    setEnviandoVideo(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const resp = await fetch(`${API_URL}/Upload/${ehVideo ? 'arquivo' : 'imagem'}`, {
        method: 'POST',
        headers: { ...tenantHeaders(), ...authHeaders() },
        body: formData,
      });
      if (!resp.ok) {
        const corpo = await resp.json().catch(() => null);
        setErroMidia(corpo?.message ?? 'Não foi possível enviar o arquivo.');
        return;
      }
      const data = await resp.json();
      setFormEmpresa(f => ({ ...f, videoUrl: data.url }));
    } catch {
      setErroMidia('Falha de conexão ao enviar o arquivo.');
    } finally {
      setEnviandoVideo(false);
    }
  };

  const buscarCepConfig = async () => {
    setBuscandoCep(true);
    const end = await buscarCep(formEmpresa.cep);
    if (end) {
      setFormEmpresa((f) => ({
        ...f,
        logradouro: end.logradouro,
        bairro: end.bairro,
        cidade: end.cidade,
        estado: end.estado,
      }));
    }
    setBuscandoCep(false);
  };

  if (!acessoPermitido) {
    return (
      <div className="space-y-6 h-full flex flex-col items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Lock size={32} className="text-gray-400" />
          </div>
          <h1 className="text-2xl font-serif font-bold text-gray-900 mb-2">Acesso Restrito</h1>
          <p className="text-gray-500 mb-6">Esta área requer autorização de administrador.</p>
          <button
            onClick={() => { setSenhaMestreModal(true); setModalAberto(true); }}
            className="bg-primary text-white px-6 py-3 rounded-xl text-sm font-medium hover:bg-primary transition-colors flex items-center gap-2 mx-auto"
          >
            <Lock size={16} /> Informar Senha Mestre
          </button>
        </div>

        {senhaMestreModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-serif font-bold text-gray-900">Senha Mestre</h2>
                <button onClick={() => { setSenhaMestreModal(false); setModalAberto(false); setSenhaMestreInput(''); setSenhaMestreErro(''); }} className="p-2 hover:bg-gray-100 rounded-xl transition-colors"><X size={20} /></button>
              </div>
              <p className="text-sm text-gray-500 mb-4">Insira a senha mestre para acessar as configurações do sistema.</p>
              {senhaMestreErro && (
                <div className="bg-gray-50 text-gray-700 p-3 rounded-xl text-sm mb-4 text-center border border-gray-200">
                  {senhaMestreErro}
                </div>
              )}
              <input
                type="password"
                value={senhaMestreInput}
                onChange={(e) => setSenhaMestreInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && validarSenhaMestre()}
                className="w-full border border-gray-300 rounded-xl p-3 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm tracking-widest text-center"
                placeholder="••••••"
                autoFocus
              />
              <div className="flex gap-3 justify-end mt-6">
                <button onClick={() => { setSenhaMestreModal(false); setModalAberto(false); setSenhaMestreInput(''); setSenhaMestreErro(''); }} className="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors text-sm">Cancelar</button>
                <button onClick={validarSenhaMestre} disabled={!senhaMestreInput.trim() || senhaMestreLoading} className={`px-5 py-2.5 rounded-xl font-medium transition-colors text-sm ${senhaMestreInput.trim() && !senhaMestreLoading ? 'bg-primary text-white hover:bg-primary' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}>
                  {senhaMestreLoading ? 'Validando...' : 'Validar'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col gap-6 min-h-0">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-serif font-bold text-gray-900 flex items-center gap-2">
            <Settings size={28} /> Configurações
          </h1>
          <p className="text-gray-500 mt-1">Gerenciamento de usuários, setores e parâmetros do sistema.</p>
        </div>
      </div>

      {tabsDisponiveis.length > 0 ? (
        <div className="inline-flex gap-1 self-start rounded-2xl border border-gray-200 bg-white px-2 py-2 shadow-sm">
          {tabsDisponiveis.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-5 py-2.5 font-medium text-sm flex items-center gap-2 rounded-xl transition-all ${
                activeTab === tab.id ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-100'
              }`}
            >
              <tab.icon size={18} /> {tab.label}
            </button>
          ))}
        </div>
      ) : (
        <div className="self-start rounded-2xl border border-gray-200 bg-white px-5 py-3 text-sm text-gray-500 shadow-sm">Você não tem permissão para visualizar as configurações do sistema.</div>
      )}

      <div className="flex-1 min-h-0 bg-white rounded-[2rem] shadow-sm border border-gray-100 overflow-hidden flex flex-col">
        {activeTab === 'usuarios' && (
          <>
            <div className="border-b border-gray-200 px-6 py-4 flex justify-between items-center bg-gray-50/50">
              <div className="flex items-center gap-4">
                <h2 className="text-lg font-serif font-semibold text-gray-800">Usuários do Sistema</h2>
                <span className="text-xs text-gray-400 bg-gray-200 px-2.5 py-1 rounded-full font-medium">{usuarios.length} cadastrados</span>
              </div>
              <div className="flex items-center gap-2">
                <SearchModal placeholder="Buscar usuário..." valor={buscaUsuario} onChange={setBuscaUsuario} />
                <button onClick={abrirNovoUsuario} className="bg-primary text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-primary transition-colors flex items-center gap-2 shadow-sm">
                  <Plus size={16} /> Novo Usuário
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-500 min-w-[720px]">
                <thead className="text-xs text-gray-700 uppercase bg-gray-50 sticky top-0">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Usuário</th>
                    <th className="px-6 py-3 font-semibold">Setores</th>
                    <th className="px-6 py-3 font-semibold">Perfil</th>
                    <th className="px-6 py-3 font-semibold">Status</th>
                    <th className="px-6 py-3 font-semibold text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {usuarios.filter(u =>
                    u.nome.toLowerCase().includes(buscaUsuario.toLowerCase()) ||
                    u.usuarioLogin.toLowerCase().includes(buscaUsuario.toLowerCase()) ||
                    u.setores.some(s => s.toLowerCase().includes(buscaUsuario.toLowerCase())) ||
                    u.perfil.toLowerCase().includes(buscaUsuario.toLowerCase())
                  ).map(usuario => (
                    <tr key={usuario.id} className="border-b border-gray-100 hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-gradient-to-br from-primary to-primary rounded-xl flex items-center justify-center text-white text-sm font-bold shadow-sm">
                            {usuario.nome.split(' ').map(n => n[0]).join('').substring(0, 2)}
                          </div>
                          <div>
                            <div className="font-medium text-gray-900">{usuario.nome}</div>
                            <div className="text-xs text-gray-400">@{usuario.usuarioLogin}</div>
                            {(usuario.empresas?.length ?? 0) > 1 && (
                              <div className="text-[10px] text-gray-500 mt-0.5">
                                {usuario.empresas!.map(e => e.nomeEmpresa).join(' · ')}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap gap-1">
                          {usuario.setores.map(setor => (
                            <span key={setor} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800">{setor}</span>
                          ))}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ring-1 ${
                          usuario.perfil === 'AdminMaster' ? 'bg-purple-50 text-purple-700 ring-purple-500/30' : usuario.perfil === 'SuperAdmin' ? 'bg-blue-50 text-blue-700 ring-blue-500/30' : 'bg-emerald-50 text-emerald-700 ring-emerald-500/30'
                        }`}>{usuario.perfil}</span>
                      </td>
                      <td className="px-6 py-4">
                        <button onClick={() => toggleAtivo(usuario.id)} className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                          usuario.ativo ? 'bg-gray-100 text-gray-800 ring-1 ring-black/20 hover:bg-gray-200' : 'bg-gray-50 text-gray-700 ring-1 ring-gray-500/20 hover:bg-gray-100'
                        }`}>
                          {usuario.ativo ? <Check size={12} /> : <X size={12} />}
                          {usuario.ativo ? 'Ativo' : 'Inativo'}
                        </button>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button onClick={() => abrirEdicao(usuario)} className="text-gray-600 hover:underline mr-3 flex items-center gap-1 inline-flex text-sm"><Edit3 size={14} /> Editar</button>
                        <button onClick={() => excluirUsuario(usuario.id)} className="text-gray-700 hover:underline flex items-center gap-1 inline-flex text-sm"><Trash2 size={14} /> Excluir</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activeTab === 'permissoes' && (
          <div className="p-6 overflow-y-auto">
            <h2 className="text-lg font-serif font-semibold text-gray-800 mb-6">Matriz de Permissões por Perfil</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="pb-3 font-semibold text-gray-700">Módulo</th>
                    <th className="pb-3 font-semibold text-center text-purple-700">AdminMaster</th>
                    <th className="pb-3 font-semibold text-center text-blue-700">SuperAdmin</th>
                    <th className="pb-3 font-semibold text-center text-emerald-700">Comum</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {[
                    { modulo: 'Dashboard', admin: true, super: true, comum: true },
                    { modulo: 'Chat Interno', admin: true, super: true, comum: true },
                    { modulo: 'Mural da Empresa', admin: true, super: true, comum: true },
                    { modulo: 'Comercial', admin: true, super: true, comum: 'Setor' },
                    { modulo: 'Separação', admin: true, super: true, comum: 'Setor' },
                    { modulo: 'Logística', admin: true, super: true, comum: 'Setor' },
                    { modulo: 'Conferência', admin: true, super: true, comum: 'Setor' },
                    { modulo: 'Entregas', admin: true, super: true, comum: 'Setor' },
                    { modulo: 'Financeiro', admin: true, super: true, comum: 'Setor' },
                    { modulo: 'Gerenciar Catálogo', admin: true, super: true, comum: 'Setor (Compras)' },
                    { modulo: 'Configurações', admin: true, super: true, comum: 'Setor (Compras)' },
                    { modulo: 'Gerenciar Usuários', admin: true, super: false, comum: 'Setor (Compras)' },
                    { modulo: 'Cadastros', admin: true, super: true, comum: 'Setor (Compras)' },
                  ].map((item, i) => (
                    <tr key={i} className="border-b border-gray-100">
                      <td className="py-3 font-medium text-gray-900">{item.modulo}</td>
                      <td className="py-3 text-center">{item.admin ? <span className="inline-flex items-center justify-center w-7 h-7 bg-purple-100 text-purple-700 rounded-lg"><Check size={16} strokeWidth={3} /></span> : <span className="inline-flex items-center justify-center w-7 h-7 bg-gray-100 text-gray-400 rounded-lg"><X size={16} strokeWidth={3} /></span>}</td>
                      <td className="py-3 text-center">{item.super ? <span className="inline-flex items-center justify-center w-7 h-7 bg-blue-100 text-blue-700 rounded-lg"><Check size={16} strokeWidth={3} /></span> : <span className="inline-flex items-center justify-center w-7 h-7 bg-gray-100 text-gray-400 rounded-lg"><X size={16} strokeWidth={3} /></span>}</td>
                      <td className="py-3 text-center">
                        {typeof item.comum === 'string' ? <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full">{item.comum}</span> : item.comum ? <span className="inline-flex items-center justify-center w-7 h-7 bg-emerald-100 text-emerald-700 rounded-lg"><Check size={16} strokeWidth={3} /></span> : <span className="inline-flex items-center justify-center w-7 h-7 bg-gray-100 text-gray-400 rounded-lg"><X size={16} strokeWidth={3} /></span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-gray-400 mt-4">"Setor" significa que o usuário só acessa o módulo se tiver o setor atribuído no perfil.</p>
          </div>
        )}

        {activeTab === 'sistema' && podeVerSistema && (
          <div className="flex flex-col h-full">
            <div className="border-b border-gray-100 px-4 sm:px-6 py-3">
              {/*
                Sub-abas do painel "Sistema" como menu de seleção (dropdown
                nativo). Substitui a antiga barra de botões, que exigia rolagem
                horizontal em telas estreitas. O <select> continua navegável por
                teclado e anunciado por leitores de tela como combobox; o chip
                com ícone à esquerda identifica a seção ativa e a seta indica que
                há mais opções.
              */}
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="sistema-tab-select" className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Seção
                </label>

                <div className="relative flex items-center gap-2 rounded-2xl border border-gray-200 bg-white py-1.5 pl-1.5 pr-3 shadow-sm transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gray-900 text-white">
                    <IconeSubAba size={16} />
                  </span>

                  <select
                    id="sistema-tab-select"
                    value={sistemaTab}
                    onChange={e => setSistemaTab(e.target.value as typeof sistemaTab)}
                    aria-label="Seção de configurações do sistema"
                    className="cursor-pointer appearance-none rounded-lg border-none bg-transparent py-1 pl-1 pr-6 text-sm font-semibold text-gray-900 transition-colors hover:text-primary focus:outline-none focus:ring-0"
                  >
                    <option value="empresa">Empresa</option>
                    <option value="loja">Loja</option>
                    <option value="aparencia">Temas</option>
                    <option value="banners">Banners de Venda</option>
                    <option value="notificacoes">Notificações</option>
                    <option value="regras">Regras</option>
                    <option value="email">E-mail</option>
                    <option value="carrinho">Carrinho</option>

                    <option value="pagamentos">Pagamentos</option>
                    <option value="cadastros">Cadastros</option>
                    <option value="bots">Bots de Atendimento</option>
                  </select>

                  <ChevronDown size={16} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {sistemaTab === 'empresa' && (
              <>
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><Building2 size={18} className="text-black" /> Dados da Empresa</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nome da Empresa *</label>
                  <input type="text" value={formEmpresa.nomeEmpresa} onChange={e => setFormEmpresa({ ...formEmpresa, nomeEmpresa: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="Nome da empresa exibido no sistema" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">CNPJ</label>
                  <input type="text" value={formEmpresa.cnpj} onChange={e => setFormEmpresa({ ...formEmpresa, cnpj: mascaraCnpj(e.target.value) })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="00.000.000/0000-00" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Telefone</label>
                  <input type="text" value={formEmpresa.telefone} onChange={e => setFormEmpresa({ ...formEmpresa, telefone: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="(00) 00000-0000" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Slogan / Subtítulo</label>
                  <input type="text" value={formEmpresa.slogan} onChange={e => setFormEmpresa({ ...formEmpresa, slogan: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="Ex.: Amendoim & Especiarias" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Endereço</label>
                  <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
                    <div className="grid gap-3 sm:grid-cols-4">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-gray-500">CEP</label>
                        <div className="flex gap-2">
                          <input type="text" value={formEmpresa.cep} onChange={e => setFormEmpresa({ ...formEmpresa, cep: mascaraCep(e.target.value) })} placeholder="00000-000" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" />
                          <button type="button" onClick={buscarCepConfig} disabled={buscandoCep} className="shrink-0 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-50">
                            {buscandoCep ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Buscar CEP'}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-500">Número</label>
                        <input type="text" value={formEmpresa.numero} onChange={e => setFormEmpresa({ ...formEmpresa, numero: e.target.value })} placeholder="123" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-500">Estado (UF)</label>
                        <input type="text" value={formEmpresa.estado} onChange={e => setFormEmpresa({ ...formEmpresa, estado: e.target.value })} maxLength={2} placeholder="PE" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-xs font-medium text-gray-500">Logradouro</label>
                        <input type="text" value={formEmpresa.logradouro} onChange={e => setFormEmpresa({ ...formEmpresa, logradouro: e.target.value })} placeholder="Rua, avenida..." className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-500">Bairro</label>
                        <input type="text" value={formEmpresa.bairro} onChange={e => setFormEmpresa({ ...formEmpresa, bairro: e.target.value })} placeholder="Centro" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-500">Cidade</label>
                        <input type="text" value={formEmpresa.cidade} onChange={e => setFormEmpresa({ ...formEmpresa, cidade: e.target.value })} placeholder="Paulista" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Logo</label>
                  <div className="flex items-center gap-4">
                    <div className="w-20 h-20 bg-white rounded-xl border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                      {formEmpresa.logoUrl ? (
                        <img src={logoFocusPorFundo(formEmpresa.logoUrl, 'claro')} alt="Logo" className="w-full h-full p-1.5 object-contain" />
                      ) : (
                        <Building2 size={28} className="text-gray-300" />
                      )}
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary transition-colors cursor-pointer shadow-sm w-fit">
                        <UploadCloud size={16} /> {enviandoLogo ? 'Enviando...' : 'Enviar Logo'}
                        <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={e => uploadLogo(e.target.files?.[0])} disabled={enviandoLogo} />
                      </label>
                      {formEmpresa.logoUrl && (
                        <button onClick={() => setFormEmpresa({ ...formEmpresa, logoUrl: '' })} className="text-sm text-gray-600 hover:underline flex items-center gap-1 w-fit">
                          <Trash2 size={14} /> Remover logo
                        </button>
                      )}
                      <p className="text-[11px] text-gray-400 italic">PNG ou JPG. A logo substitui a marca exibida em todo o sistema.</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100 mt-3">
                    <div>
                      <div className="font-medium text-gray-900 text-sm">Esta imagem é um logotipo?</div>
                      <div className="text-xs text-gray-400">Logotipos (PNG/JPG) são exibidos maiores verticalmente no topo da loja e ocultam o nome da empresa.</div>
                    </div>
                    <button onClick={() => setFormEmpresa({ ...formEmpresa, logoEhLogotipo: !formEmpresa.logoEhLogotipo })} className={`w-11 h-6 rounded-full transition-all relative shrink-0 ${formEmpresa.logoEhLogotipo ? 'bg-primary' : 'bg-gray-300'}`}>
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm border border-gray-300 transition-all ${formEmpresa.logoEhLogotipo ? 'left-6' : 'left-1'}`} />
                    </button>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 mt-6">
                <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><ImageIcon size={18} className="text-black" /> Vídeo / Foto de Fundo</h3>
                <p className="text-[11px] text-gray-400 mb-2">Exibido como fundo da tela de login e da hero da loja.</p>
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 bg-white rounded-xl border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                    {formEmpresa.videoUrl ? (
                      /\.(jpe?g|png|webp|gif)(\?.*)?$/i.test(formEmpresa.videoUrl) ? (
                        <img src={midiaUrl(formEmpresa.videoUrl)} alt="Fundo" className="w-full h-full object-cover" />
                      ) : (
                        <video src={midiaUrl(formEmpresa.videoUrl)} muted playsInline className="w-full h-full object-cover" />
                      )
                    ) : (
                      <Building2 size={28} className="text-gray-300" />
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary transition-colors cursor-pointer shadow-sm w-fit">
                      <UploadCloud size={16} /> {enviandoVideo ? 'Enviando...' : 'Enviar Vídeo/Foto'}
                      <input type="file" accept="video/mp4,video/webm,video/quicktime,image/png,image/jpeg" className="hidden" onChange={e => uploadFundo(e.target.files?.[0])} disabled={enviandoVideo} />
                    </label>
                    {erroMidia && <p className="text-xs text-red-600">{erroMidia}</p>}
                    {formEmpresa.videoUrl && (
                      <button onClick={() => setFormEmpresa({ ...formEmpresa, videoUrl: '' })} className="text-sm text-gray-600 hover:underline flex items-center gap-1 w-fit">
                        <Trash2 size={14} /> Remover fundo
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-3">
                  <input type="text" value={formEmpresa.videoUrl} onChange={e => setFormEmpresa({ ...formEmpresa, videoUrl: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="Ou cole a URL do vídeo/foto" />
                </div>
              </div>
              </div>
                <EditorLinktree
                  slug={configSistema.slug}
                  nomeEmpresa={configSistema.nomeEmpresa}
                  slogan={configSistema.slogan}
                  logoUrl={configSistema.logoUrl}
                  corPrincipal={corPrincipal}
                  linksBio={formEmpresa.linksBio}
                  aparencia={linktreeAparencia}
                  onLinksChange={(valor) => setFormEmpresa({ ...formEmpresa, linksBio: valor })}
                  onAparenciaChange={setLinktreeAparencia}
                  erros={errosLinktree}
                />

              <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 mt-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="font-semibold text-gray-800 flex items-center gap-2"><Route size={18} className="text-black" /> Links de Redirecionamento</h3>
                  <a href={`/${configSistema.slug}/r/exemplo`} target="_blank" rel="noopener noreferrer" className="text-xs font-bold bg-white border border-gray-200 hover:bg-gray-50 px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-sm text-gray-700"><ExternalLink size={14}/> Testar URL</a>
                </div>
                <p className="text-[12px] text-gray-500 mb-4">Crie atalhos de URL para campanhas e materiais impressos, tipo <span className="font-semibold text-gray-700">/{configSistema.slug}/r/SEU-ALIAS</span>. Redirecionam para um produto, categoria, ofertas ou um link externo.</p>

                <div className="mt-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Configuração dos Redirecionamentos (Formato JSON)</label>
                  <textarea
                    rows={6}
                    value={formEmpresa.redirecionamentos}
                    onChange={e => setFormEmpresa({ ...formEmpresa, redirecionamentos: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white font-mono text-gray-600"
                    placeholder={`[\n  { "alias": "amendoim-torrado", "tipo": "produto", "destino": "Amendoim Torrado" },\n  { "alias": "ofertas", "tipo": "oferta" },\n  { "alias": "categoria-graos", "tipo": "categoria", "destino": "Grãos" },\n  { "alias": "whatsapp", "tipo": "externo", "url": "https://wa.me/5581999999999" }\n]`}
                  />
                  <p className="text-[11px] mt-1.5 text-gray-400">Tipos: <span className="font-mono">produto</span> (destino = nome do produto), <span className="font-mono">categoria</span> (destino = nome da categoria), <span className="font-mono">oferta</span> (abre as ofertas), <span className="font-mono">externo</span> (url = link completo). Deixe em branco para desativar.</p>
                </div>
              </div>

              <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 mt-6">
                <div className="flex justify-between items-center mb-2">
                  <h3 className="font-semibold text-gray-800 flex items-center gap-2"><Truck size={18} className="text-black" /> Frete / Entrega</h3>
                </div>
                <p className="text-[12px] text-gray-500 mb-4">Defina o frete por faixas de quilometragem usando o CEP da empresa como referência. O cliente informa o CEP no carrinho e o sistema calcula a distância aproximada automaticamente.</p>

                <label className="flex items-center justify-between bg-white border border-gray-200 rounded-xl px-4 py-3 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-gray-900">Cobrar frete nas entregas</div>
                    <div className="text-xs text-gray-500">Habilita o campo "Simular frete" no carrinho da loja.</div>
                  </div>
                  <input type="checkbox" checked={formEmpresa.freteAtivo} onChange={e => setFormEmpresa({ ...formEmpresa, freteAtivo: e.target.checked })} className="h-5 w-5 accent-primary" />
                </label>

                {formEmpresa.freteAtivo && (
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between mb-1">
                      <div className="text-xs font-medium text-gray-500">FAIXAS DE QUILOMETRAGEM</div>
                      <button type="button" onClick={() => setFaixasFrete(f => [...f, { id: 0, ateKm: 0, valor: 0, valorIdaVolta: null }])} className="text-xs font-bold text-black hover:underline flex items-center gap-1"><Plus size={14} /> Adicionar faixa</button>
                    </div>
                    {faixasFrete.length === 0 && (
                      <div className="text-xs text-gray-400 bg-white border border-dashed border-gray-300 rounded-xl p-3 text-center">Nenhuma faixa cadastrada. Adicione a primeira faixa (ex.: até 5 km — R$ 10,00).</div>
                    )}
                    {faixasFrete.map((f, i) => (
                      <div key={i} className="bg-white border border-gray-200 rounded-xl p-2 space-y-2">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 flex items-center gap-2">
                            <span className="text-xs text-gray-500">até</span>
                            <input type="number" min={0.1} step={0.5} value={f.ateKm || ''} onChange={e => { const v = parseFloat(e.target.value) || 0; setFaixasFrete(faixas => faixas.map((x, xi) => xi === i ? { ...x, ateKm: v } : x)); }} className="w-20 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" />
                            <span className="text-xs text-gray-500">km</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-500">R$</span>
                            <input type="number" min={0} step={0.5} value={f.valor || ''} onChange={e => { const v = parseFloat(e.target.value) || 0; setFaixasFrete(faixas => faixas.map((x, xi) => xi === i ? { ...x, valor: v } : x)); }} className="w-24 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" />
                            <span className="text-xs text-gray-500 whitespace-nowrap">só ida</span>
                          </div>
                          <button type="button" onClick={() => setFaixasFrete(faixas => faixas.filter((_, xi) => xi !== i))} className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"><Trash2 size={16} /></button>
                        </div>
                        {/* Ida e volta: campo opcional. Vazio significa "o dobro do valor da ida". */}
                        <div className="flex items-center gap-2 pl-1">
                          <span className="text-xs text-gray-400">R$</span>
                          <input
                            type="number"
                            min={0}
                            step={0.5}
                            placeholder={((f.valor || 0) * 2).toFixed(2)}
                            value={f.valorIdaVolta ?? ''}
                            onChange={e => {
                              const bruto = e.target.value;
                              // Texto vazio precisa virar null, não 0: null é o que
                              // diz ao servidor "use o dobro da ida".
                              const v = bruto === '' ? null : parseFloat(bruto);
                              setFaixasFrete(faixas => faixas.map((x, xi) => xi === i ? { ...x, valorIdaVolta: v !== null && Number.isNaN(v) ? null : v } : x));
                            }}
                            className="w-24 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                          />
                          <span className="text-xs text-gray-400">
                            ida e volta — em branco usa {(f.valor || 0).toFixed(2).replace('.', ',')} × 2
                          </span>
                        </div>
                      </div>
                    ))}
                    {faixasFrete.length > 1 && (
                      <p className="text-[11px] text-gray-400">As faixas são ordenadas automaticamente por quilometragem. O valor de frete cadastrado no produto é somado ao valor da faixa.</p>
                    )}
                  </div>
                )}

                {formEmpresa.freteAtivo && (
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between mb-1">
                      <div className="text-xs font-medium text-gray-500">PREÇO POR ESTADO</div>
                      <button type="button" onClick={() => setRegioesFrete(r => [...r, { id: 0, uf: '', valor: 0, valorIdaVolta: null }])} className="text-xs font-bold text-black hover:underline flex items-center gap-1"><Plus size={14} /> Adicionar estado</button>
                    </div>

                    <p className="text-[11px] text-gray-500">
                      Quando o estado do destino tem preço aqui, ele substitui a faixa por quilometragem.
                      Isso corrige o caso em que duas capitais do mesmo estado ficam mais distantes entre si
                      do que capitais de estados vizinhos. Sem preço cadastrado, vale a faixa por distância — como sempre.
                    </p>

                    {regioesFrete.length === 0 && (
                      <div className="text-xs text-gray-400 bg-white border border-dashed border-gray-300 rounded-xl p-3 text-center">
                        Nenhum estado cadastrado. O frete segue pelas faixas de quilometragem.
                      </div>
                    )}

                    {regioesFrete.map((r, i) => {
                      const repetida = regioesFrete.some(
                        (x, xi) => xi !== i && x.uf.trim().toUpperCase() === r.uf.trim().toUpperCase() && r.uf.trim().length > 0
                      );
                      return (
                      <div key={i} className={`bg-white border rounded-xl p-2 space-y-2 ${repetida ? 'border-red-300' : 'border-gray-200'}`}>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 flex items-center gap-2">
                            <span className="text-xs text-gray-500">UF</span>
                            <input
                              list="ufs-brasil"
                              maxLength={2}
                              value={r.uf}
                              onChange={e => {
                                const v = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
                                setRegioesFrete(regioes => regioes.map((x, xi) => xi === i ? { ...x, uf: v } : x));
                              }}
                              placeholder="SP"
                              className="w-16 border border-gray-200 rounded-lg px-2 py-1.5 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                            />
                            {/* Sugestão das 27 siglas: evita cadastro com "são paulo"
                                ou "S", que nunca casariam com a UF do destino. */}
                            <datalist id="ufs-brasil">
                              {UFS.map(uf => <option key={uf} value={uf} />)}
                            </datalist>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-500">R$</span>
                            <input type="number" min={0} step={0.5} value={r.valor || ''} onChange={e => { const v = parseFloat(e.target.value) || 0; setRegioesFrete(regioes => regioes.map((x, xi) => xi === i ? { ...x, valor: v } : x)); }} className="w-24 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" />
                            <span className="text-xs text-gray-500 whitespace-nowrap">só ida</span>
                          </div>
                          <button type="button" onClick={() => setRegioesFrete(regioes => regioes.filter((_, xi) => xi !== i))} className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"><Trash2 size={16} /></button>
                        </div>
                        <div className="flex items-center gap-2 pl-1">
                          <span className="text-xs text-gray-400">R$</span>
                          <input
                            type="number"
                            min={0}
                            step={0.5}
                            placeholder={((r.valor || 0) * 2).toFixed(2)}
                            value={r.valorIdaVolta ?? ''}
                            onChange={e => {
                              const bruto = e.target.value;
                              // Vazio precisa virar null, não 0: null é o que diz ao
                              // servidor "use o dobro da ida".
                              const v = bruto === '' ? null : parseFloat(bruto);
                              setRegioesFrete(regioes => regioes.map((x, xi) => xi === i ? { ...x, valorIdaVolta: v !== null && Number.isNaN(v) ? null : v } : x));
                            }}
                            className="w-24 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                          />
                          <span className="text-xs text-gray-400">
                            ida e volta — em branco usa {(r.valor || 0).toFixed(2).replace('.', ',')} × 2
                          </span>
                        </div>
                        {repetida && (
                          <p className="text-[11px] text-red-600 pl-1">Este estado já está na lista. Cada estado pode ter um preço só.</p>
                        )}
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
              </>
            )}

            {sistemaTab === 'loja' && (
              <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-6 items-start">
                <div className="space-y-6">
                  <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
                    <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><Store size={18} className="text-black" /> HeroPage</h3>
                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Título da HeroPage</label>
                        <input type="text" value={formEmpresa.tituloHero} onChange={e => setFormEmpresa({ ...formEmpresa, tituloHero: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="Ex.: O melhor da natureza para a sua loja." />
                        <p className="text-[11px] text-gray-400 mt-1 italic">Texto principal exibido sobre o vídeo/foto de fundo da loja.</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Subtexto da HeroPage</label>
                        <input type="text" value={formEmpresa.subtextoHero} onChange={e => setFormEmpresa({ ...formEmpresa, subtextoHero: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="Ex.: Sua distribuidora de produtos naturais" />
                        <p className="text-[11px] text-gray-400 mt-1 italic">Frase curta exibida abaixo do título da loja.</p>
                      </div>
                      <div className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-100">
                        <div>
                          <div className="font-medium text-gray-900 text-sm">Nome abaixo da logo</div>
                          <div className="text-xs text-gray-400">Exibir o nome da empresa escrito logo abaixo da logo na HeroPage</div>
                        </div>
                        <button onClick={() => setFormEmpresa({ ...formEmpresa, exibirNomeAbaixoLogo: !formEmpresa.exibirNomeAbaixoLogo })} className={`w-11 h-6 rounded-full transition-all relative ${formEmpresa.exibirNomeAbaixoLogo ? 'bg-primary' : 'bg-gray-300'}`}>
                          <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm border border-gray-300 transition-all ${formEmpresa.exibirNomeAbaixoLogo ? 'left-6' : 'left-1'}`} />
                        </button>
                      </div>
                      <div className="bg-white rounded-xl border border-gray-100 p-4">
                        <div className="font-medium text-gray-900 text-sm mb-1">Destaque da Hero</div>
                        <p className="text-xs text-gray-400 mb-3">Conteúdo exibido no cartão destacado à direita da Hero (design Wild).</p>
                        <div className="space-y-2">
                          {[
                            { key: 'produto', nome: 'Produto', descricao: 'Mostra o card do primeiro produto em destaque.' },
                            { key: 'mascote', nome: 'Mascote', descricao: 'Mostra uma imagem (PNG/JPEG) enviada por você.' },
                            { key: 'nenhum', nome: 'Nenhum', descricao: 'Não exibe cartão destacado na Hero.' },
                          ].map(opcao => (
                            <div key={opcao.key} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                              <div>
                                <div className="font-medium text-gray-900 text-sm">{opcao.nome}</div>
                                <div className="text-xs text-gray-400">{opcao.descricao}</div>
                              </div>
                              <button onClick={() => setFormEmpresa({ ...formEmpresa, heroImagemTipo: opcao.key })} className={`w-11 h-6 rounded-full transition-all relative ${formEmpresa.heroImagemTipo === opcao.key ? 'bg-primary' : 'bg-gray-300'}`}>
                                <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm border border-gray-300 transition-all ${formEmpresa.heroImagemTipo === opcao.key ? 'left-6' : 'left-1'}`} />
                              </button>
                            </div>
                          ))}
                        </div>
                        {formEmpresa.heroImagemTipo === 'mascote' && (
                          <div className="mt-3 flex items-center gap-4">
                            <div className="w-16 h-16 bg-white rounded-xl border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                              {formEmpresa.mascoteUrl ? (
                                <img src={midiaUrl(formEmpresa.mascoteUrl)} alt="Mascote" className="w-full h-full object-contain" />
                              ) : (
                                <ImageIcon size={22} className="text-gray-300" />
                              )}
                            </div>
                            <div className="flex flex-col gap-2">
                              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary transition-colors cursor-pointer shadow-sm w-fit">
                                <UploadCloud size={16} /> {enviandoMascote ? 'Enviando...' : 'Enviar Mascote'}
                                <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={e => uploadMascote(e.target.files?.[0])} disabled={enviandoMascote} />
                              </label>
                              {formEmpresa.mascoteUrl && (
                                <button onClick={() => setFormEmpresa({ ...formEmpresa, mascoteUrl: '' })} className="text-sm text-gray-600 hover:underline flex items-center gap-1 w-fit">
                                  <Trash2 size={14} /> Remover mascote
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
                    <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><LayoutGrid size={18} className="text-black" /> Tipo de Menu</h3>
                    <div className="space-y-3">
                      {[
                        { key: 'dock', nome: 'Dock fixo no topo', descricao: 'Barra flutuante no topo (no mobile vira um dock inferior).' },
                        { key: 'hamburguer', nome: 'Hambúrguer', descricao: 'Menu recolhido, aberto pelo botão no topo da loja.' },
                        { key: 'lateral', nome: 'Lateral recolhido', descricao: 'Menu colapsado na lateral esquerda da loja.' },
                      ].map(opcao => (
                        <div key={opcao.key} className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-100">
                          <div>
                            <div className="font-medium text-gray-900 text-sm">{opcao.nome}</div>
                            <div className="text-xs text-gray-400">{opcao.descricao}</div>
                          </div>
                          <button onClick={() => setFormEmpresa({ ...formEmpresa, tipoMenu: opcao.key })} className={`w-11 h-6 rounded-full transition-all relative ${formEmpresa.tipoMenu === opcao.key ? 'bg-primary' : 'bg-gray-300'}`}>
                            <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm border border-gray-300 transition-all ${formEmpresa.tipoMenu === opcao.key ? 'left-6' : 'left-1'}`} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
                    <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><ShoppingCart size={18} className="text-black" /> Tipo de Carrinho</h3>
                    <div className="space-y-3">
                      {[
                        { key: 'pagina', nome: 'Página dedicada', descricao: 'O carrinho abre como uma página cheia da loja.' },
                        { key: 'drawer', nome: 'Drawer lateral', descricao: 'O carrinho desliza pela lateral direita sobre o catálogo.' },
                      ].map(opcao => (
                        <div key={opcao.key} className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-100">
                          <div>
                            <div className="font-medium text-gray-900 text-sm">{opcao.nome}</div>
                            <div className="text-xs text-gray-400">{opcao.descricao}</div>
                          </div>
                          <button onClick={() => setFormEmpresa({ ...formEmpresa, tipoCarrinho: opcao.key })} className={`w-11 h-6 rounded-full transition-all relative ${formEmpresa.tipoCarrinho === opcao.key ? 'bg-primary' : 'bg-gray-300'}`}>
                            <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm border border-gray-300 transition-all ${formEmpresa.tipoCarrinho === opcao.key ? 'left-6' : 'left-1'}`} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 xl:sticky xl:top-4">
                  <h3 className="font-semibold text-gray-800 mb-1 flex items-center gap-2"><Eye size={18} className="text-black" /> Pré-visualização</h3>
                  <p className="text-[11px] text-gray-400 mb-4">Esboço em baixa fidelidade da loja conforme as opções selecionadas.</p>
                  <PreviewLoja
                    tituloHero={formEmpresa.tituloHero}
                    subtextoHero={formEmpresa.subtextoHero}
                    exibirNomeAbaixoLogo={formEmpresa.exibirNomeAbaixoLogo}
                    tipoMenu={formEmpresa.tipoMenu}
                    tipoCarrinho={formEmpresa.tipoCarrinho}
                    nomeEmpresa={formEmpresa.nomeEmpresa}
                  />
                </div>
              </div>
            )}

            {sistemaTab === 'aparencia' && (
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><Palette size={18} className="text-black" /> Aparência</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Cor Principal</label>
                  <SeletorCor
                    valor={corPrincipal}
                    onChange={v => { setCorPrincipal(v); atualizarConfig({ corPrincipal: v }); }}
                  />
                  <p className="text-[11px] text-gray-400 mt-2 italic">A cor é aplicada imediatamente em todo o sistema.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Design do e-commerce</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {Object.entries(DESIGNS_ECOMMERCE).map(([key, d]) => {
                      const prev = key === 'wild' ? coresWild(corPrincipal || '#5500b2', corSecundaria || '#f97316', corFonte || undefined) : d;
                      return (
                      <button
                        key={key}
                        onClick={() => { setDesignEcommerce(key); atualizarConfig({ designEcommerce: key }); }}
                        className={`text-left rounded-2xl p-4 transition-all border-2 ${designEcommerce === key ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-3">
                          <span className="h-5 w-5 rounded-full border border-black/10" style={{ background: prev.bg }} />
                          <span className="h-5 w-5 rounded-full border border-black/10" style={{ background: prev.card }} />
                          <span className="h-5 w-5 rounded-full border border-black/10" style={{ background: prev.strong }} />
                          <span className="h-5 w-5 rounded-full border border-black/10" style={{ background: prev.text }} />
                        </div>
                        <div className={`text-sm font-semibold ${designEcommerce === key ? 'text-gray-900' : 'text-gray-700'}`}>{d.nome}</div>
                        {d.descricao && <div className="text-[11px] text-gray-400 leading-snug mt-1">{d.descricao}</div>}
                      </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-gray-400 mt-2 italic">Estilo visual da loja: fundo, cards, bordas, botões e tons de texto do e-commerce.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Fonte</label>
                  <select
                    value={fonte}
                    onChange={e => { setFonte(e.target.value); atualizarConfig({ fonte: e.target.value }); }}
                    className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white"
                  >
                    {Object.entries(FONTES_ECOMMERCE).map(([key, f]) => (
                      <option key={key} value={key}>{f.nome}</option>
                    ))}
                  </select>
                  <p className="text-[11px] text-gray-400 mt-2 italic">Tipografia dos títulos e do corpo do e-commerce.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Cor Secundária</label>
                  <SeletorCor
                    valor={corSecundaria}
                    onChange={v => { setCorSecundaria(v); atualizarConfig({ corSecundaria: v }); }}
                  />
                  <p className="text-[11px] text-gray-400 mt-2 italic">Cor de destaque do e-commerce: separadores, avisos e botões secundários.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Cor da Fonte</label>
                  <SeletorCor
                    valor={corFonte}
                    onChange={v => { setCorFonte(v); atualizarConfig({ corFonte: v }); }}
                    valorPadrao="#18181b"
                  />
                  <button onClick={() => { setCorFonte(''); atualizarConfig({ corFonte: '' }); }} className="text-[11px] text-gray-500 hover:underline mt-2 italic">
                    Usar cor padrão do design
                  </button>
                  <p className="text-[11px] text-gray-400 mt-2 italic">Cor dos títulos e textos principais da loja.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Vídeo / Foto de Fundo</label>
                  <p className="text-[11px] text-gray-400 mb-2">Exibido como fundo da tela de login da empresa.</p>
                  <div className="flex items-center gap-4">
                    <div className="w-20 h-20 bg-white rounded-xl border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                      {formEmpresa.videoUrl ? (
                        /\.(jpe?g|png|webp|gif)(\?.*)?$/i.test(formEmpresa.videoUrl) ? (
                          <img src={midiaUrl(formEmpresa.videoUrl)} alt="Fundo" className="w-full h-full object-cover" />
                        ) : (
                          <video src={midiaUrl(formEmpresa.videoUrl)} muted playsInline className="w-full h-full object-cover" />
                        )
                      ) : (
                        <Building2 size={28} className="text-gray-300" />
                      )}
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary transition-colors cursor-pointer shadow-sm w-fit">
                        <UploadCloud size={16} /> {enviandoVideo ? 'Enviando...' : 'Enviar Vídeo/Foto'}
                        <input type="file" accept="video/mp4,video/webm,video/quicktime,image/png,image/jpeg" className="hidden" onChange={e => uploadFundo(e.target.files?.[0])} disabled={enviandoVideo} />
                      </label>
                      {erroMidia && <p className="text-xs text-red-600">{erroMidia}</p>}
                      {formEmpresa.videoUrl && (
                        <button onClick={() => setFormEmpresa({ ...formEmpresa, videoUrl: '' })} className="text-sm text-gray-600 hover:underline flex items-center gap-1 w-fit">
                          <Trash2 size={14} /> Remover fundo
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-3">
                    <input type="text" value={formEmpresa.videoUrl} onChange={e => setFormEmpresa({ ...formEmpresa, videoUrl: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="Ou cole a URL do vídeo/foto" />
                  </div>
                </div>
              </div>
            </div>
            )}

            {sistemaTab === 'banners' && (
              <BannersAdmin />
            )}

            {sistemaTab === 'bots' && (
              <ConfiguracoesBots />
            )}

            {sistemaTab === 'notificacoes' && (
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><Bell size={18} className="text-black" /> Notificações</h3>
              <div className="space-y-3">
                {[
                  { key: 'email' as const, label: 'Notificações por E-mail', descricao: 'Receber alertas importantes por e-mail' },
                  { key: 'push' as const, label: 'Notificações Push', descricao: 'Notificações no navegador' },
                  { key: 'pedido' as const, label: 'Alertas de Pedido', descricao: 'Aviso quando um pedido mudar de status' },
                ].map(item => (
                  <div key={item.key} className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-100">
                    <div>
                      <div className="font-medium text-gray-900 text-sm">{item.label}</div>
                      <div className="text-xs text-gray-400">{item.descricao}</div>
                    </div>
                    <button onClick={() => setNotificacoes({ ...notificacoes, [item.key]: !notificacoes[item.key] })} className={`w-11 h-6 rounded-full transition-all relative ${notificacoes[item.key] ? 'bg-primary' : 'bg-gray-300'}`}>
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm border border-gray-300 transition-all ${notificacoes[item.key] ? 'left-6' : 'left-1'}`} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            )}

            {sistemaTab === 'regras' && (
            <div className="space-y-6">
              <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
                <h3 className="font-semibold text-gray-800 mb-1 flex items-center gap-2"><Building2 size={18} className="text-black" /> Tipo de Empresa</h3>
                <p className="text-[12px] text-gray-500 mb-4">Escolha o perfil do seu negócio. O sistema ajusta automaticamente o fluxo operacional (separação, conferência, entregas e peso) para cada tipo. Você pode ajustar as opções manualmente abaixo.</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Object.entries(TIPOS_EMPRESA).map(([key, t]) => {
                    const preset = PRESET_TIPO_EMPRESA[key];
                    const selecionado = fluxoOperacional.tipoEmpresa === key;
                    const ativo = (preset?.entregaTerceirizada && !preset.usarRotas);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFluxoOperacional({ ...fluxoOperacional, tipoEmpresa: key, ...preset })}
                        className={`text-left rounded-2xl p-4 transition-all border-2 bg-white ${selecionado ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'}`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="font-semibold text-gray-900 text-sm">{t.nome}</div>
                          {selecionado && <Check size={16} className="text-primary" />}
                        </div>
                        <div className="text-[11px] text-gray-500 leading-snug mb-2">{t.descricao}</div>
                        <div className="flex flex-wrap gap-1.5">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium ${preset?.separacaoAtiva ? 'bg-gray-100 text-gray-700' : 'bg-gray-50 text-gray-400 line-through'}`}><Package size={10} /> Separação</span>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium ${preset?.conferenciaAtiva ? 'bg-gray-100 text-gray-700' : 'bg-gray-50 text-gray-400 line-through'}`}><CheckSquare size={10} /> Conferência</span>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium ${preset?.entregaTerceirizada ? 'bg-gray-100 text-gray-700' : 'bg-gray-50 text-gray-400 line-through'}`}><Truck size={10} /> Entrega terceirizada</span>
                          {ativo && <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium ${preset?.usarRotas ? 'bg-gray-100 text-gray-700' : 'bg-gray-50 text-gray-400 line-through'}`}><Route size={10} /> Rotas próprias</span>}
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium ${preset?.usarPeso ? 'bg-gray-100 text-gray-700' : 'bg-gray-50 text-gray-400 line-through'}`}><Scale size={10} /> Peso</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
                <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><SlidersHorizontal size={18} className="text-black" /> Fluxo Operacional</h3>
                <div className="space-y-2">
                  {[
                    { key: 'separacaoAtiva' as const, icon: Package, titulo: 'Separação de pedidos', descricao: 'Ativa o módulo de separação dos itens antes da expedição.' },
                    { key: 'conferenciaAtiva' as const, icon: CheckSquare, titulo: 'Conferência de saída', descricao: 'Confere os itens separados antes de liberar para a entrega.' },
                    { key: 'entregaTerceirizada' as const, icon: Truck, titulo: 'Entrega terceirizada', descricao: 'A entrega é feita por transportadora/terceiros, sem frota própria. Desativa rotas e veículos internos.' },
                    { key: 'usarRotas' as const, icon: Route, titulo: 'Usar rotas de entrega', descricao: 'Organiza as entregas do dia em rotas com motorista e veículo.' },
                    { key: 'usarPeso' as const, icon: Scale, titulo: 'Usar peso nos pedidos', descricao: 'Exibe e calcula o peso dos produtos nos pedidos e entregas.' },
                  ].map(item => (
                    <div key={item.key} className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-100">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 text-gray-400"><item.icon size={18} /></div>
                        <div>
                          <div className="font-medium text-gray-900 text-sm">{item.titulo}</div>
                          <div className="text-xs text-gray-400 max-w-md">{item.descricao}</div>
                        </div>
                      </div>
                      <button
                        onClick={() => setFluxoOperacional({ ...fluxoOperacional, [item.key]: !fluxoOperacional[item.key] })}
                        className={`w-11 h-6 rounded-full transition-all relative shrink-0 ${fluxoOperacional[item.key] ? 'bg-primary' : 'bg-gray-300'}`}
                      >
                        <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm border border-gray-300 transition-all ${fluxoOperacional[item.key] ? 'left-6' : 'left-1'}`} />
                      </button>
                    </div>
                  ))}
                  {fluxoOperacional.entregaTerceirizada && (
                    <p className="text-[11px] text-gray-400 italic px-1">Com a entrega terceirizada, o módulo de Logística (rotas e veículos) fica oculto e a aba Entregas passa a focar a saída do pedido.</p>
                  )}
                </div>
              </div>
            </div>
            )}

            {sistemaTab === 'email' && (
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><Mail size={18} className="text-black" /> Configuração de E-mail (SMTP)</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-100">
                  <div>
                    <div className="font-medium text-gray-900 text-sm">Notificações por E-mail</div>
                    <div className="text-xs text-gray-400">Enviar e-mails ao cliente em transições de pedido</div>
                  </div>
                  <button onClick={() => setSmtpForm({ ...smtpForm, emailNotificacoesAtivo: !smtpForm.emailNotificacoesAtivo })} className={`w-11 h-6 rounded-full transition-all relative ${smtpForm.emailNotificacoesAtivo ? 'bg-primary' : 'bg-gray-300'}`}>
                    <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm border border-gray-300 transition-all ${smtpForm.emailNotificacoesAtivo ? 'left-6' : 'left-1'}`} />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Host SMTP *</label>
                    <input type="text" value={smtpForm.smtpHost} onChange={e => setSmtpForm({ ...smtpForm, smtpHost: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="smtp.gmail.com" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Porta</label>
                    <input type="number" value={smtpForm.smtpPort} onChange={e => setSmtpForm({ ...smtpForm, smtpPort: parseInt(e.target.value) || 587 })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Usuário SMTP *</label>
                    <input type="text" value={smtpForm.smtpUsuario} onChange={e => setSmtpForm({ ...smtpForm, smtpUsuario: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="seu@email.com" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Senha SMTP *</label>
                    <input type="password" value={smtpForm.smtpSenha} onChange={e => setSmtpForm({ ...smtpForm, smtpSenha: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="••••••••" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Nome do Remetente</label>
                    <input type="text" value={smtpForm.smtpNomeRemetente} onChange={e => setSmtpForm({ ...smtpForm, smtpNomeRemetente: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="Nome da Empresa" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">E-mail do Remetente</label>
                    <input type="email" value={smtpForm.smtpEmailRemetente} onChange={e => setSmtpForm({ ...smtpForm, smtpEmailRemetente: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="noreply@empresa.com" />
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-gray-100">
                  <input type="checkbox" id="smtpSsl" checked={smtpForm.smtpUsarSsl} onChange={e => setSmtpForm({ ...smtpForm, smtpUsarSsl: e.target.checked })} className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary" />
                  <label htmlFor="smtpSsl" className="text-sm text-gray-700">Usar SSL/TLS (STARTTLS)</label>
                </div>
              </div>
            </div>
            )}

            {sistemaTab === 'carrinho' && (
            <div className="space-y-6">
              <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
                <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><ShoppingCart size={18} className="text-black" /> Lembrete de Carrinho Abandonado</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-100">
                    <div>
                      <div className="font-medium text-gray-900 text-sm">Ativar Lembretes</div>
                      <div className="text-xs text-gray-400">Enviar lembrete quando o carrinho ficar abandonado</div>
                    </div>
                    <button onClick={() => setCarrinhoForm({ ...carrinhoForm, carrinhoLembreteAtivo: !carrinhoForm.carrinhoLembreteAtivo })} className={`w-11 h-6 rounded-full transition-all relative ${carrinhoForm.carrinhoLembreteAtivo ? 'bg-primary' : 'bg-gray-300'}`}>
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm border border-gray-300 transition-all ${carrinhoForm.carrinhoLembreteAtivo ? 'left-6' : 'left-1'}`} />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Tempo até lembrete (min)</label>
                      <input type="number" value={carrinhoForm.carrinhoLembreteMinutos} onChange={e => setCarrinhoForm({ ...carrinhoForm, carrinhoLembreteMinutos: parseInt(e.target.value) || 30 })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Repetir (0-3 vezes)</label>
                      <input type="number" min={0} max={3} value={carrinhoForm.carrinhoLembreteRepetir} onChange={e => setCarrinhoForm({ ...carrinhoForm, carrinhoLembreteRepetir: Math.min(3, Math.max(0, parseInt(e.target.value) || 0)) })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Intervalo repetição (min)</label>
                      <input type="number" value={carrinhoForm.carrinhoLembreteIntervaloRepeticao} onChange={e => setCarrinhoForm({ ...carrinhoForm, carrinhoLembreteIntervaloRepeticao: parseInt(e.target.value) || 120 })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Canal de envio</label>
                    <div className="flex gap-2">
                      {[
                        { value: 'email', label: 'E-mail' },
                        { value: 'whatsapp', label: 'WhatsApp' },
                        { value: 'ambos', label: 'Ambos' },
                      ].map(opt => (
                        <button key={opt.value} onClick={() => setCarrinhoForm({ ...carrinhoForm, carrinhoLembreteCanal: opt.value })} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${carrinhoForm.carrinhoLembreteCanal === opt.value ? 'bg-primary text-white shadow-sm' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {(carrinhoForm.carrinhoLembreteCanal === 'whatsapp' || carrinhoForm.carrinhoLembreteCanal === 'ambos') && (
              <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
                <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><MessageSquare size={18} className="text-black" /> Evolution API (WhatsApp)</h3>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">URL da API</label>
                      <input type="text" value={carrinhoForm.evolutionApiUrl} onChange={e => setCarrinhoForm({ ...carrinhoForm, evolutionApiUrl: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="http://localhost:8080" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">API Key</label>
                      <input type="password" onChange={e => setCarrinhoForm({ ...carrinhoForm, evolutionApiInstance: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="sua-api-key" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Nome da Instância</label>
                      <input type="text" value={carrinhoForm.evolutionApiInstance} onChange={e => setCarrinhoForm({ ...carrinhoForm, evolutionApiInstance: e.target.value })} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white" placeholder="minha-instancia" />
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-gray-100">
                    <input type="checkbox" id="evoSsl" checked={carrinhoForm.evolutionApiSsl} onChange={e => setCarrinhoForm({ ...carrinhoForm, evolutionApiSsl: e.target.checked })} className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary" />
                    <label htmlFor="evoSsl" className="text-sm text-gray-700">Usar SSL (HTTPS)</label>
                  </div>
                </div>
              </div>
              )}
            </div>
            )}

            {/* Prospecção - Google Maps */}
            {sistemaTab === 'carrinho' && (
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 mt-4">
              <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><MapPin size={18} className="text-black" /> Prospecção (Google Maps)</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Chave da API do Google Maps</label>
                  <input
                    type="password"
                    value={prospeccaoForm.googleMapsApiKey}
                    onChange={e => setProspeccaoForm({ ...prospeccaoForm, googleMapsApiKey: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white"
                    placeholder="AIza..."
                  />
                  <p className="text-xs text-gray-400 mt-1">
                    Necessária para busca de prospects. Obtenha em{' '}
                    <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                      Google Cloud Console
                    </a>{' '}
                    (Places API habilitada).
                  </p>
                </div>
              </div>
            </div>
            )}

            {/* Etiquetas e Impressoras - o que sai no papel e para onde vai */}
            {/* Pagamentos - a loja oferece cartão e com qual chave o
                navegador se apresenta. Nada aqui é credencial de cobrança. */}
            {sistemaTab === 'pagamentos' && (
            <>
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <h3 className="font-semibold text-gray-800 mb-1 flex items-center gap-2"><CreditCard size={18} className="text-black" /> Cartão de crédito e débito</h3>
              <p className="text-xs text-gray-400 mb-4">Com ligado, o cartão aparece como forma de pagamento na vitrine e o comprador preenche o formulário na própria loja.</p>

              <label className="flex items-start gap-3 p-3 bg-white rounded-xl border border-gray-100 cursor-pointer transition hover:border-primary/40">
                <input
                  type="checkbox"
                  checked={pagamentoForm.pagamentoCartaoAtivo}
                  onChange={e => setPagamentoForm({ ...pagamentoForm, pagamentoCartaoAtivo: e.target.checked })}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-primary focus:ring-primary/30"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-gray-800">Oferecer cartão na vitrine</span>
                  <span className="block text-xs text-gray-400">O comprador escolhe cartão, preenche os dados e vê a aprovação antes de fechar o pedido.</span>
                </span>
              </label>

              {!cartaoDisponivel && (
                <p className="text-xs mt-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 p-3">
                  <span className="font-semibold">Servidor ainda sem credencial de cobrança:</span> enquanto não houver <code>MP_ACCESS_TOKEN</code> no ambiente da API, a vitrine não exibe o cartão. Ligar este interruptor sozinho não cobra nada.
                </p>
              )}

              {cartaoDisponivel && !pagamentoForm.pagamentoCartaoAtivo && (
                <p className="text-xs mt-3 rounded-xl bg-gray-100 border border-gray-200 text-gray-600 p-3">
                  O servidor já tem credencial de cobrança, mas esta loja não está oferecendo cartão. A vitrine mantém oculta a opção.
                </p>
              )}
            </div>

            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <h3 className="font-semibold text-gray-800 mb-1 flex items-center gap-2"><KeyRound size={18} className="text-black" /> Public Key da aplicação</h3>
              <p className="text-xs text-gray-400 mb-4">Identifica a aplicação no navegador para o formulário de cartão montar. É chave pública: não cobra nada, não autentica ninguém e vai para a página mesmo.</p>

              <label htmlFor="mp-public-key" className="block text-xs font-semibold text-gray-500 mb-1">Chave pública (Mercado Pago)</label>
              <input
                id="mp-public-key"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={pagamentoForm.mercadoPagoPublicKey}
                onChange={e => setPagamentoForm({ ...pagamentoForm, mercadoPagoPublicKey: e.target.value })}
                placeholder="APP_USR-..."
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white"
              />
              <p className="text-xs text-gray-400 mt-1">Painel do Mercado Pago → Desenvolvedores → Aplicação → Credenciais. A chave de produção é outra da de teste. Deixe vazio para apagar a chave gravada.</p>

              {cartaoDisponivel && pagamentoForm.pagamentoCartaoAtivo && !pagamentoForm.mercadoPagoPublicKey.trim() && (
                <p className="text-xs mt-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 p-3">
                  <span className="font-semibold">Falta a chave pública:</span> o cartão está oferecido e o servidor cobra, mas sem ela o formulário não monta no navegador - a vitrine mostrará o cartão como indisponível.
                </p>
              )}
            </div>

            {/* Access Token - sensível, só admin vê */}
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 mt-4">
              <h3 className="font-semibold text-gray-800 mb-1 flex items-center gap-2"><KeyRound size={18} className="text-black" /> Access Token do Mercado Pago</h3>
              <p className="text-xs text-gray-400 mb-4">Credencial de cobrança (privada). Cada empresa deve ter a sua. Deixe vazio para usar o fallback global do servidor (<code>MP_ACCESS_TOKEN</code> no .env). <strong>Só administradores veem este campo.</strong></p>

              <label htmlFor="mp-access-token" className="block text-xs font-semibold text-gray-500 mb-1">Access Token (Mercado Pago)</label>
              <input
                id="mp-access-token"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={pagamentoForm.mercadoPagoAccessToken}
                onChange={e => setPagamentoForm({ ...pagamentoForm, mercadoPagoAccessToken: e.target.value })}
                placeholder="APP_USR-... (deixe vazio para remover)"
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white"
              />
              <p className="text-xs text-gray-400 mt-1">Painel do Mercado Pago → Desenvolvedores → Aplicação → Credenciais. A chave de produção é outra da de teste. Deixe vazio para apagar o token desta empresa (volta ao fallback global).</p>
            </div>

            {/* Meios de Pagamento Personalizados */}
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 mt-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-gray-800 mb-1 flex items-center gap-2"><CreditCard size={18} className="text-black" /> Meios de Pagamento</h3>
                <button
                  onClick={() => setMeioEditando({ id: 0, nome: '', tipo: '', permiteParcelamento: false, parcelasMaximas: 0, taxaPercentual: 0, taxaFixa: 0, ativo: true, ordem: meiosPagamento.length })}
                  className="px-4 py-2 text-sm font-semibold text-white bg-primary rounded-xl hover:bg-primary/90 transition-colors flex items-center gap-2"
                >
                  <Plus size={16} /> Novo Meio
                </button>
              </div>
              <p className="text-xs text-gray-400 mb-4">Configure os meios de pagamento disponíveis na vitrine. Defina nome, tipo, taxas e se permite parcelamento.</p>

              {meiosPagamento.length === 0 && (
                <p className="text-xs text-gray-400 text-center py-4">Nenhum meio de pagamento configurado. Clique em "Novo Meio" para adicionar.</p>
              )}

              <div className="space-y-3">
                {meiosPagamento.map((meio) => (
                  <div key={meio.id} className="bg-white rounded-xl p-4 border border-gray-100 flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-800">{meio.nome}</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{meio.tipo}</span>
                        {meio.permiteParcelamento && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">Parcelado até {meio.parcelasMaximas || '∞'}x</span>
                        )}
                        <span className="text-xs text-gray-500">Taxa: {meio.taxaPercentual.toFixed(2)}% + R$ {meio.taxaFixa.toFixed(2)}</span>
                        {meio.ativo ? (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">Ativo</span>
                        ) : (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">Inativo</span>
                        )}
                      </div>
                      <div className="text-xs text-gray-400 mt-1">
                        Ordem: {meio.ordem} | Taxa fixa: R$ {meio.taxaFixa.toFixed(2)} | Taxa %: {meio.taxaPercentual.toFixed(2)}%
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={meio.ativo}
                          onChange={() => {
                            const updated = meiosPagamento.map(m => m.id === meio.id ? { ...m, ativo: !m.ativo } : m);
                            setMeiosPagamento(updated);
                          }}
                          className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/30"
                        />
                        <span className="text-xs text-gray-600">Ativo</span>
                      </label>
                      <button
                        onClick={() => setMeioEditando({ ...meio })}
                        className="px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 rounded-lg transition-colors"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Excluir "${meio.nome}"?`)) {
                            setMeiosPagamento(meiosPagamento.filter(m => m.id !== meio.id));
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            </>
            )}

            {/* Cadastros - setores de usuários e meios de pagamento em um só
                lugar. Os dois CRUDs são imediatos (endpoints próprios), por
                isso a sub-aba não usa o botão global "Salvar Configurações". */}
            {sistemaTab === 'cadastros' && (
            <>
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <div className="flex items-start justify-between gap-3 mb-1">
                <div>
                  <h3 className="font-semibold text-gray-800 flex items-center gap-2"><Users size={18} className="text-black" /> Setores de usuários</h3>
                  <p className="text-xs text-gray-400">Definem o que cada usuário acessa e agrupam módulos por categoria.</p>
                </div>
                <button onClick={() => setSetorEditando({ id: 0, nome: '', categorias: '' })} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-xs font-semibold transition-colors shrink-0">
                  <Plus size={14} /> Novo setor
                </button>
              </div>

              <div className="space-y-2 mt-4">
                {carregandoSetores && (
                  <p className="flex items-center justify-center gap-2 py-6 text-sm text-gray-400">
                    <Loader2 size={16} className="animate-spin" /> Carregando setores...
                  </p>
                )}
                {!carregandoSetores && setoresCadastro.length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-6">Nenhum setor cadastrado.</p>
                )}
                {setoresCadastro.map((setor) => (
                  <div key={setor.id} className="bg-white rounded-xl p-3 border border-gray-100 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-gray-800 truncate">{setor.nome}</span>
                        {(setor.categorias ?? '').split(';').map(c => c.trim()).filter(Boolean).map(c => (
                          <span key={c} className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{c}</span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => setSetorEditando({ id: setor.id, nome: setor.nome, categorias: setor.categorias ?? '' })} className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"><Edit3 size={15} /></button>
                      <button onClick={() => excluirSetor(setor.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={15} /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <div className="flex items-start justify-between gap-3 mb-1">
                <div>
                  <h3 className="font-semibold text-gray-800 flex items-center gap-2"><Scale size={18} className="text-black" /> Unidades de medida</h3>
                  <p className="text-xs text-gray-400">Siglas usadas no catálogo e na venda por peso (kg, g, un...).</p>
                </div>
                <button onClick={() => setUnidadeEditando({ id: 0, nome: '', sigla: '', ativo: true, ordem: unidadesMedida.length + 1 })} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-xs font-semibold transition-colors shrink-0">
                  <Plus size={14} /> Nova unidade
                </button>
              </div>

              <div className="space-y-2 mt-4">
                {carregandoUnidades && (
                  <p className="flex items-center justify-center gap-2 py-6 text-sm text-gray-400">
                    <Loader2 size={16} className="animate-spin" /> Carregando unidades...
                  </p>
                )}
                {!carregandoUnidades && unidadesMedida.length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-6">Nenhuma unidade cadastrada.</p>
                )}
                {unidadesMedida.map(u => (
                  <div key={u.id} className="bg-white rounded-xl p-3 border border-gray-100 flex items-center gap-3">
                    <span className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg bg-secondary px-2 font-mono text-xs font-bold text-gray-700">{u.sigla}</span>
                    <div className="flex-1 min-w-0 flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-gray-800 truncate">{u.nome}</span>
                      {!u.ativo && <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">Inativa</span>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => setUnidadeEditando({ ...u })} className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"><Edit3 size={15} /></button>
                      <button onClick={() => excluirUnidade(u.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={15} /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <div className="flex items-start justify-between gap-3 mb-1">
                <div>
                  <h3 className="font-semibold text-gray-800 flex items-center gap-2"><CreditCard size={18} className="text-black" /> Meios de pagamento</h3>
                  <p className="text-xs text-gray-400">Formas de pagamento aceitas no checkout da loja.</p>
                </div>
                <button onClick={() => setMeioEditando({ id: 0, nome: '', tipo: '', permiteParcelamento: false, parcelasMaximas: 0, taxaPercentual: 0, taxaFixa: 0, ativo: true, ordem: meiosPagamento.length + 1 })} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-xs font-semibold transition-colors shrink-0">
                  <Plus size={14} /> Novo meio
                </button>
              </div>

              <div className="space-y-2 mt-4">
                {meiosPagamento.length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-6">Nenhum meio de pagamento cadastrado.</p>
                )}
                {meiosPagamento.map((meio) => (
                  <div key={meio.id} className="bg-white rounded-xl p-3 border border-gray-100 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-gray-800 truncate">{meio.nome}</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{meio.tipo}</span>
                        <button
                          type="button"
                          onClick={() => alternarMeioAtivo(meio.id)}
                          title={meio.ativo ? 'Clique para desativar' : 'Clique para ativar'}
                          className={`text-xs px-2 py-0.5 rounded-full transition-colors ${meio.ativo ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}
                        >
                          {meio.ativo ? 'Ativo' : 'Inativo'}
                        </button>
                      </div>
                      <span className="text-xs text-gray-400">Taxa: {meio.taxaPercentual.toFixed(2)}% + R$ {meio.taxaFixa.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => setMeioEditando(meio)} className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"><Edit3 size={15} /></button>
                      <button onClick={() => excluirMeioPagamento(meio.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={15} /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            </>
            )}

            {sistemaTab !== 'bots' && sistemaTab !== 'cadastros' && (
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={restaurarPadrao} className="px-6 py-3 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 shadow-sm">
                <SlidersHorizontal size={16} /> Configuração Padrão
              </button>
              <button onClick={salvarConfigSistema} disabled={salvandoConfig || !formEmpresa.nomeEmpresa.trim()} className={`px-6 py-3 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 shadow-sm ${
                corSalva ? 'bg-gray-800 text-white shadow-black/20' : salvandoConfig || !formEmpresa.nomeEmpresa.trim() ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-primary text-white hover:bg-primary shadow-black/20'
              }`}>
                {corSalva ? <><Check size={16} /> Salvo!</> : salvandoConfig ? 'Salvando...' : <><Save size={16} /> Salvar Configurações</>}
              </button>
            </div>
            )}
            </div>
          </div>
        )}

        {activeTab === 'etiquetas' && (
          <div className="p-4 sm:p-6 space-y-5 overflow-y-auto">
            {/* Modelos de etiqueta: geometria do rolo */}
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-semibold text-gray-800 flex items-center gap-2"><Printer size={18} className="text-black" /> Modelos de etiqueta</h3>
                  <p className="text-xs text-gray-400">Geometria do rolo: tamanho, margem, fonte e resolução definem o que cabe na etiqueta.</p>
                </div>
                <button
                  onClick={() => setModeloEditando({ id: 0, nome: '', tipo: 'Expedicao', larguraMm: 100, alturaMm: 150, margemMm: 2, alturaLinhaMm: 4, tamanhoFonteMm: 2.5, dpi: 203, ativo: true, padrao: false })}
                  className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-xs font-semibold transition-colors shrink-0"
                >
                  <Plus size={14} /> Novo modelo
                </button>
              </div>

              {modeloEditando && (
                <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-gray-500 mb-1">Nome *</label>
                      <input value={modeloEditando.nome} onChange={e => setModeloEditando(m => m && ({ ...m, nome: e.target.value }))} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" placeholder="Ex.: Rolo 100×150" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 mb-1">Tipo</label>
                      <select value={modeloEditando.tipo} onChange={e => setModeloEditando(m => m && ({ ...m, tipo: e.target.value }))} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20">
                        <option value="Expedicao">Expedição</option>
                        <option value="Produto">Produto</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                    {([
                      ['larguraMm', 'Largura (mm)'],
                      ['alturaMm', 'Altura (mm)'],
                      ['margemMm', 'Margem (mm)'],
                      ['alturaLinhaMm', 'Altura linha'],
                      ['tamanhoFonteMm', 'Fonte (mm)'],
                    ] as const).map(([campo, rotulo]) => (
                      <div key={campo}>
                        <label className="block text-xs font-bold text-gray-500 mb-1">{rotulo}</label>
                        <input type="number" step="0.1" min="0" value={modeloEditando[campo]} onChange={e => setModeloEditando(m => m && ({ ...m, [campo]: parseFloat(e.target.value) || 0 }))} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" />
                      </div>
                    ))}
                    <div>
                      <label className="block text-xs font-bold text-gray-500 mb-1">DPI</label>
                      <select value={modeloEditando.dpi} onChange={e => setModeloEditando(m => m && ({ ...m, dpi: parseInt(e.target.value) || 203 }))} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20">
                        <option value={203}>203</option>
                        <option value={300}>300</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                      <input type="checkbox" checked={modeloEditando.ativo} onChange={e => setModeloEditando(m => m && ({ ...m, ativo: e.target.checked }))} className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/30" /> Ativo
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                      <input type="checkbox" checked={modeloEditando.padrao} onChange={e => setModeloEditando(m => m && ({ ...m, padrao: e.target.checked }))} className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/30" /> Padrão do tipo
                    </label>
                    <div className="ml-auto flex gap-2">
                      <button onClick={() => setModeloEditando(null)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-xl text-sm font-medium transition-colors">Cancelar</button>
                      <button onClick={salvarModeloEtiqueta} disabled={!modeloEditando.nome.trim()} className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${modeloEditando.nome.trim() ? 'bg-primary text-white' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}>{modeloEditando.id === 0 ? 'Criar' : 'Salvar'}</button>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {carregandoModelos && (
                  <p className="sm:col-span-2 flex items-center justify-center gap-2 py-6 text-sm text-gray-400">
                    <Loader2 size={16} className="animate-spin" /> Carregando modelos...
                  </p>
                )}
                {!carregandoModelos && modelosEtiqueta.length === 0 && (
                  <p className="sm:col-span-2 text-sm text-gray-400 text-center py-6">Nenhum modelo cadastrado.</p>
                )}
                {modelosEtiqueta.map(m => (
                  <div key={m.id} className="bg-white rounded-xl p-3 border border-gray-100 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-gray-800 truncate">{m.nome}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${m.tipo === 'Expedicao' ? 'bg-blue-50 text-blue-700' : 'bg-violet-50 text-violet-700'}`}>
                          {m.tipo === 'Expedicao' ? 'Expedição' : 'Produto'}
                        </span>
                        {m.padrao && <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">Padrão</span>}
                        {!m.ativo && <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">Inativo</span>}
                      </div>
                      {typeof m.dimensao === 'string' && <span className="text-xs text-gray-400">{m.dimensao}</span>}
                    </div>
                    {m.empresaId !== 0 ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => setModeloEditando({ id: m.id, nome: m.nome, tipo: m.tipo, larguraMm: m.larguraMm ?? 0, alturaMm: m.alturaMm ?? 0, margemMm: m.margemMm ?? 0, alturaLinhaMm: m.alturaLinhaMm ?? 0, tamanhoFonteMm: m.tamanhoFonteMm ?? 0, dpi: m.dpi ?? 203, ativo: m.ativo === true, padrao: m.padrao === true })} className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"><Edit3 size={15} /></button>
                        <button onClick={() => excluirModeloEtiqueta(m.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={15} /></button>
                      </div>
                    ) : (
                      <span className="text-[10px] uppercase tracking-wide text-gray-400 shrink-0">catálogo</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Campos impressos - expedição */}
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <h3 className="font-semibold text-gray-800 mb-1 flex items-center gap-2"><Printer size={18} className="text-black" /> Campos impressos - Expedição</h3>
              <p className="text-xs text-gray-400 mb-4">Uma etiqueta por pedido, com o endereço de entrega. O que estiver desligado não sai no papel.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(Object.keys(ROTULOS_EXPEDICAO) as (keyof FlagsExpedicao)[]).map(chave => (
                  <label key={chave} className="flex items-start gap-3 p-3 bg-white rounded-xl border border-gray-100 cursor-pointer transition hover:border-primary/40">
                    <input
                      type="checkbox"
                      checked={etiquetaForm.expedicao[chave]}
                      onChange={e => setEtiquetaForm({ ...etiquetaForm, expedicao: { ...etiquetaForm.expedicao, [chave]: e.target.checked } })}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-primary focus:ring-primary/30"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-gray-800">{ROTULOS_EXPEDICAO[chave].rotulo}</span>
                      <span className="block text-xs text-gray-400">{ROTULOS_EXPEDICAO[chave].ajuda}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Campos impressos - produto */}
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <h3 className="font-semibold text-gray-800 mb-1 flex items-center gap-2"><Printer size={18} className="text-black" /> Campos impressos - Produto</h3>
              <p className="text-xs text-gray-400 mb-4">Uma por item separado, colada no produto.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(Object.keys(ROTULOS_PRODUTO) as (keyof FlagsProduto)[]).map(chave => (
                  <label key={chave} className="flex items-start gap-3 p-3 bg-white rounded-xl border border-gray-100 cursor-pointer transition hover:border-primary/40">
                    <input
                      type="checkbox"
                      checked={etiquetaForm.produto[chave]}
                      onChange={e => setEtiquetaForm({ ...etiquetaForm, produto: { ...etiquetaForm.produto, [chave]: e.target.checked } })}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-primary focus:ring-primary/30"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-gray-800">{ROTULOS_PRODUTO[chave].rotulo}</span>
                      <span className="block text-xs text-gray-400">{ROTULOS_PRODUTO[chave].ajuda}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Impressoras e formato */}
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
              <h3 className="font-semibold text-gray-800 mb-1 flex items-center gap-2"><Printer size={18} className="text-black" /> Impressoras e formato</h3>
              <p className="text-xs text-gray-400 mb-4">Nome exato da impressora como aparece em Impressoras do Windows. Em branco, o servidor usa a impressora padrão do tipo de etiqueta.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="impressora-expedicao" className="block text-sm font-medium text-gray-700 mb-1">Impressora da expedição</label>
                  <input
                    id="impressora-expedicao"
                    type="text"
                    autoComplete="off"
                    value={etiquetaForm.impressoraExpedicao}
                    onChange={e => setEtiquetaForm({ ...etiquetaForm, impressoraExpedicao: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white"
                    placeholder="Zebra ZD421"
                  />
                </div>
                <div>
                  <label htmlFor="impressora-produto" className="block text-sm font-medium text-gray-700 mb-1">Impressora de produto</label>
                  <input
                    id="impressora-produto"
                    type="text"
                    autoComplete="off"
                    value={etiquetaForm.impressoraProduto}
                    onChange={e => setEtiquetaForm({ ...etiquetaForm, impressoraProduto: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white"
                    placeholder="TSC TE200"
                  />
                </div>
                <div>
                  <label htmlFor="formato-impressao" className="block text-sm font-medium text-gray-700 mb-1">Formato padrão de impressão</label>
                  <select
                    id="formato-impressao"
                    value={etiquetaForm.impressaoFormatoPadrao}
                    onChange={e => setEtiquetaForm({ ...etiquetaForm, impressaoFormatoPadrao: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white cursor-pointer"
                  >
                    <option value="html">HTML (navegador)</option>
                    <option value="escpos">ESC/POS (térmica)</option>
                    <option value="zpl">ZPL (Zebra)</option>
                  </select>
                </div>
              </div>
            </div>

            <button
              onClick={salvarConfigSistema}
              disabled={salvandoConfig}
              className={`px-6 py-3 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 shadow-sm ${salvandoConfig ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-primary text-white shadow-black/20'}`}
            >
              <Save size={16} /> {salvandoConfig ? 'Salvando...' : 'Salvar configurações de etiquetas'}
            </button>
          </div>
        )}
      </div>

      {isModalOpen &&
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-xl p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-serif font-bold text-gray-900">{usuarioEditando ? 'Editar Usuário' : 'Novo Usuário'}</h2>
              <button onClick={() => { setIsModalOpen(false); setModalAberto(false); setUsuarioEditando(null); }} className="p-2 hover:bg-gray-100 rounded-xl transition-colors"><X size={20} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nome Completo *</label>
                <input type="text" value={formNovoUsuario.nome} onChange={e => setFormNovoUsuario({ ...formNovoUsuario, nome: e.target.value })} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm" placeholder="Digite o nome..." />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Usuário *</label>
                <input type="text" value={formNovoUsuario.usuarioLogin} onChange={e => setFormNovoUsuario({ ...formNovoUsuario, usuarioLogin: e.target.value })} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm" placeholder="Nome de usuário para login..." />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{usuarioEditando ? 'Nova Senha (deixe vazio para manter)' : 'Senha *'}</label>
                <input type="password" value={formNovoUsuario.senha} onChange={e => setFormNovoUsuario({ ...formNovoUsuario, senha: e.target.value })} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm" placeholder="••••••••" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Perfil de Acesso</label>
                <select value={formNovoUsuario.perfil} onChange={e => setFormNovoUsuario({ ...formNovoUsuario, perfil: e.target.value })} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm">
                  {perfis.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Empresas (matriz e filiais)</label>
                {empresasGrupo.length > 1 ? (
                  <div className="flex flex-wrap gap-2">
                    {empresasGrupo.map(emp => (
                      <button key={emp.id} type="button" onClick={() => toggleEmpresaForm(emp.id)} className={`px-3 py-2 rounded-xl text-sm font-medium transition-all ${formNovoUsuario.empresas.includes(emp.id) ? 'bg-primary text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                        {emp.nomeEmpresa}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400">Nenhuma filial cadastrada para este grupo ainda.</p>
                )}
                <p className="text-xs text-gray-400 mt-1">O usuário poderá alternar entre as empresas selecionadas sem deslogar.</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Setores (Máx. {setoresConfig.maxPorUsuario})</label>
                <div className="flex flex-wrap gap-2">
                  {setores.map(setor => (
                    <button key={setor} onClick={() => toggleSetorForm(setor)} className={`px-3 py-2 rounded-xl text-sm font-medium transition-all ${formNovoUsuario.setores.includes(setor) ? 'bg-primary text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                      {setor}
                    </button>
                  ))}
                </div>
                {formNovoUsuario.setores.length >= setoresConfig.maxPorUsuario && (
                  <p className="text-xs text-gray-600 mt-1">Máximo de {setoresConfig.maxPorUsuario} setores atingido.</p>
                )}
              </div>
            </div>
            <div className="flex gap-3 justify-end mt-8">
              <button onClick={() => { setIsModalOpen(false); setModalAberto(false); setUsuarioEditando(null); }} className="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors text-sm">Cancelar</button>
              <button onClick={salvarUsuario} disabled={!formNovoUsuario.nome.trim() || !formNovoUsuario.usuarioLogin.trim() || loading} className={`px-5 py-2.5 rounded-xl font-medium transition-colors text-sm ${formNovoUsuario.nome.trim() && formNovoUsuario.usuarioLogin.trim() && !loading ? 'bg-primary text-white hover:bg-primary' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}>
                {loading ? 'Salvando...' : usuarioEditando ? 'Salvar Alterações' : 'Cadastrar Usuário'}
              </button>
            </div>
          </div>
        </div>
      }
      {/* Modal: Editar/Criar Meio de Pagamento */}
      {meioEditando && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-serif font-bold text-gray-900">{meioEditando.id === 0 ? 'Novo Meio de Pagamento' : 'Editar Meio de Pagamento'}</h2>
              <button onClick={() => setMeioEditando(null)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors"><X size={20} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nome *</label>
                <input type="text" value={meioEditando.nome} onChange={e => setMeioEditando({ ...meioEditando, nome: e.target.value })} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm" placeholder="Ex.: Cartão de Crédito" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tipo *</label>
                <select value={meioEditando.tipo} onChange={e => setMeioEditando({ ...meioEditando, tipo: e.target.value })} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm">
                  <option value="">Selecione...</option>
                  <option value="Cartao">Cartão de Crédito</option>
                  <option value="CartaoDebito">Cartão de Débito</option>
                  <option value="Pix">PIX</option>
                  <option value="Boleto">Boleto</option>
                  <option value="Dinheiro">Dinheiro</option>
                  <option value="Outro">Outro</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Taxa % (ex.: 3.99)</label>
                  <input type="number" step="0.01" min="0" value={meioEditando.taxaPercentual} onChange={e => setMeioEditando({ ...meioEditando, taxaPercentual: parseFloat(e.target.value) || 0 })} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm" placeholder="3.99" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Taxa Fixa R$ (ex.: 0.50)</label>
                  <input type="number" step="0.01" min="0" value={meioEditando.taxaFixa} onChange={e => setMeioEditando({ ...meioEditando, taxaFixa: parseFloat(e.target.value) || 0 })} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm" placeholder="0.50" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={meioEditando.permiteParcelamento} onChange={e => setMeioEditando({ ...meioEditando, permiteParcelamento: e.target.checked })} className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/30" />
                    <span className="text-sm text-gray-700">Permite Parcelamento</span>
                  </label>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Parcelas Máximas (0 = ilimitado)</label>
                  <input type="number" min="0" value={meioEditando.parcelasMaximas} onChange={e => setMeioEditando({ ...meioEditando, parcelasMaximas: parseInt(e.target.value) || 0 })} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm" placeholder="12" />
                </div>
              </div>
              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={meioEditando.ativo} onChange={e => setMeioEditando({ ...meioEditando, ativo: e.target.checked })} className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/30" />
                  <span className="text-sm text-gray-700">Ativo</span>
                </label>
              </div>
              <div className="flex gap-3 justify-end mt-8">
                <button onClick={() => setMeioEditando(null)} className="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors text-sm">Cancelar</button>
                <button onClick={salvarMeioPagamento} disabled={!meioEditando.nome.trim() || !meioEditando.tipo.trim()} className={`px-5 py-2.5 rounded-xl font-medium transition-colors text-sm ${meioEditando.nome.trim() && meioEditando.tipo.trim() ? 'bg-primary text-white hover:bg-primary' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}>
                  {meioEditando.id === 0 ? 'Criar' : 'Salvar Alterações'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {setorEditando &&
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-serif font-bold text-gray-900">{setorEditando.id === 0 ? 'Novo Setor' : 'Editar Setor'}</h2>
              <button onClick={() => setSetorEditando(null)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors"><X size={20} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nome</label>
                <input value={setorEditando.nome} onChange={e => setSetorEditando({ ...setorEditando, nome: e.target.value })} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm" placeholder="Ex.: Financeiro" autoFocus />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Categorias</label>
                <input value={setorEditando.categorias} onChange={e => setSetorEditando({ ...setorEditando, categorias: e.target.value })} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm" placeholder="Ex.: Títulos;Parcelas;Relatórios" />
                <p className="text-[11px] text-gray-400 mt-1">Separe as categorias por ponto e vírgula (;).</p>
                <div className="flex items-center gap-2 flex-wrap mt-2">
                  {setorEditando.categorias.split(';').map(c => c.trim()).filter(Boolean).map(c => (
                    <span key={c} className="inline-flex items-center gap-1 text-xs pl-2 pr-1 py-0.5 rounded-full bg-gray-100 text-gray-600">
                      {c}
                      <button
                        type="button"
                        onClick={() => setSetorEditando(s => s && ({
                          ...s,
                          categorias: s.categorias.split(';').map(x => x.trim()).filter(x => x && x !== c).join(';'),
                        }))}
                        className="rounded-full p-0.5 hover:bg-gray-200 transition-colors"
                        title={`Remover ${c}`}
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex gap-3 justify-end mt-8">
              <button onClick={() => setSetorEditando(null)} className="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors text-sm">Cancelar</button>
              <button onClick={salvarSetor} disabled={!setorEditando.nome.trim()} className={`px-5 py-2.5 rounded-xl font-medium transition-colors text-sm ${setorEditando.nome.trim() ? 'bg-primary text-white' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}>
                {setorEditando.id === 0 ? 'Criar' : 'Salvar Alterações'}
              </button>
            </div>
          </div>
        </div>
      }

      {unidadeEditando &&
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-serif font-bold text-gray-900">{unidadeEditando.id === 0 ? 'Nova Unidade de Medida' : 'Editar Unidade de Medida'}</h2>
              <button onClick={() => setUnidadeEditando(null)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors"><X size={20} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nome</label>
                <input value={unidadeEditando.nome} onChange={e => setUnidadeEditando(u => u && ({ ...u, nome: e.target.value }))} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm" placeholder="Ex.: Quilograma" autoFocus />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Sigla</label>
                  <input value={unidadeEditando.sigla} maxLength={10} onChange={e => setUnidadeEditando(u => u && ({ ...u, sigla: e.target.value }))} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm font-mono" placeholder="kg" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Ordem</label>
                  <input type="number" min="0" value={unidadeEditando.ordem} onChange={e => setUnidadeEditando(u => u && ({ ...u, ordem: parseInt(e.target.value) || 0 }))} className="w-full border border-gray-300 rounded-xl p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm" />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={unidadeEditando.ativo} onChange={e => setUnidadeEditando(u => u && ({ ...u, ativo: e.target.checked }))} className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/30" />
                <span className="text-sm text-gray-700">Disponível para uso</span>
              </label>
            </div>
            <div className="flex gap-3 justify-end mt-8">
              <button onClick={() => setUnidadeEditando(null)} className="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors text-sm">Cancelar</button>
              <button onClick={salvarUnidade} disabled={!unidadeEditando.nome.trim() || !unidadeEditando.sigla.trim()} className={`px-5 py-2.5 rounded-xl font-medium transition-colors text-sm ${unidadeEditando.nome.trim() && unidadeEditando.sigla.trim() ? 'bg-primary text-white' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}>
                {unidadeEditando.id === 0 ? 'Criar' : 'Salvar Alterações'}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  );
}

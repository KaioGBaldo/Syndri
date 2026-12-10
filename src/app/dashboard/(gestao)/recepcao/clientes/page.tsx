'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { CargoUsuario, LABELS_STATUS_OS, StatusOS } from '@/lib/types';
import {
  formatarCep,
  formatarCpfCnpj,
  formatarTelefone,
  somenteNumeros,
} from '@/lib/mascaras';
import {
  actionAtualizarCliente,
  actionCadastrarCliente,
} from '@/actions/recepcao.actions';
import {
  ArrowLeft,
  Search,
  UserPlus,
  Users,
  Smartphone,
  ShieldCheck,
  ShieldOff,
  Plus,
  Trash2,
  Wrench,
  X,
  Edit3,
  Save,
  ChevronRight,
  Mail,
  MapPin,
  Phone,
  FileText,
  Calendar,
} from 'lucide-react';

interface PessoaAutorizada {
  nome: string;
  telefone: string;
}

interface HistoricoOS {
  id: string;
  numero_os: number;
  equipamento_tipo: string;
  marca_modelo: string;
  numero_serie: string | null;
  defeito_relatado: string;
  status: StatusOS;
  garantia_ate: string | null;
  criado_em: string;
  valor_total: number;
}

interface ClienteCompleto {
  id: string;
  nome: string;
  cpf_cnpj: string;
  telefone_whatsapp: string;
  cep: string | null;
  email: string | null;
  consentimento_marketing_lgpd: boolean;
  criado_em: string;
  pessoas_autorizadas: PessoaAutorizada[];
  ordens_servico?: HistoricoOS[];
}

const CARGOS_PODEM_EDITAR_CLIENTE: CargoUsuario[] = ['DONO', 'GERENTE', 'CAIXA'];

export default function ClientesPage() {
  const supabase = createClient();
  const router = useRouter();

  const [cargoUsuario, setCargoUsuario] = useState<CargoUsuario>('TECNICO');
  const [busca, setBusca] = useState('');
  const [clientes, setClientes] = useState<ClienteCompleto[]>([]);
  const [carregando, setCarregando] = useState(true);

  // Modal de Novo Cadastro
  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [salvandoNovo, setSalvandoNovo] = useState(false);
  const [erroNovo, setErroNovo] = useState('');

  const [novoNome, setNovoNome] = useState('');
  const [novoCpfCnpj, setNovoCpfCnpj] = useState('');
  const [novoTelefone, setNovoTelefone] = useState('');
  const [novoCep, setNovoCep] = useState('');
  const [novoEmail, setNovoEmail] = useState('');
  const [novoOptInLgpd, setNovoOptInLgpd] = useState(false);
  const [novosAutorizados, setNovosAutorizados] = useState<PessoaAutorizada[]>([]);

  // Modal de Ficha Completa / Edição do Cliente
  const [clienteFicha, setClienteFicha] = useState<ClienteCompleto | null>(null);
  const [modoEdicao, setModoEdicao] = useState(false);
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [erroEdicao, setErroEdicao] = useState('');

  const [editNome, setEditNome] = useState('');
  const [editCpfCnpj, setEditCpfCnpj] = useState('');
  const [editTelefone, setEditTelefone] = useState('');
  const [editCep, setEditCep] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editOptInLgpd, setEditOptInLgpd] = useState(false);
  const [editAutorizados, setEditAutorizados] = useState<PessoaAutorizada[]>([]);

  const podeEditarCliente = CARGOS_PODEM_EDITAR_CLIENTE.includes(cargoUsuario);

  async function carregarDados() {
    setCarregando(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: perfil } = await supabase
        .from('perfis_usuarios')
        .select('cargo')
        .eq('id', user.id)
        .single();

      if (perfil) {
        setCargoUsuario(perfil.cargo as CargoUsuario);
      }
    }

    const { data } = await supabase
      .from('clientes')
      .select(`
        id,
        nome,
        cpf_cnpj,
        telefone_whatsapp,
        cep,
        email,
        consentimento_marketing_lgpd,
        criado_em,
        pessoas_autorizadas,
        ordens_servico(
          id,
          numero_os,
          equipamento_tipo,
          marca_modelo,
          numero_serie,
          defeito_relatado,
          status,
          garantia_ate,
          criado_em,
          valor_total
        )
      `)
      .order('criado_em', { ascending: false })
      .limit(100);

    if (data) {
      const lista = data as unknown as ClienteCompleto[];
      setClientes(lista);

      // Mantém a ficha aberta sincronizada após edição
      if (clienteFicha) {
        const atualizado = lista.find((item) => item.id === clienteFicha.id);
        if (atualizado) setClienteFicha(atualizado);
      }
    }
    setCarregando(false);
  }

  useEffect(() => {
    carregarDados();
  }, []);

  function abrirModalNovoCadastro() {
    setErroNovo('');
    setNovoNome('');
    setNovoCpfCnpj('');
    setNovoTelefone('');
    setNovoCep('');
    setNovoEmail('');
    setNovoOptInLgpd(false);
    setNovosAutorizados([]);
    setModalNovoAberto(true);
  }

  async function handleSalvarNovoCliente(e: React.FormEvent) {
    e.preventDefault();
    setErroNovo('');
    setSalvandoNovo(true);

    const res = await actionCadastrarCliente({
      nome: novoNome,
      cpf_cnpj: novoCpfCnpj,
      telefone_whatsapp: novoTelefone,
      cep: novoCep || undefined,
      email: novoEmail || undefined,
      consentimento_marketing_lgpd: novoOptInLgpd,
      pessoas_autorizadas: novosAutorizados,
    });

    setSalvandoNovo(false);

    if (!res.ok) {
      setErroNovo(res.error || 'Erro ao cadastrar cliente.');
      return;
    }

    setModalNovoAberto(false);
    await carregarDados();
  }

  function abrirFichaCliente(cliente: ClienteCompleto) {
    setClienteFicha(cliente);
    setModoEdicao(false);
    setErroEdicao('');
    preencherEstadosEdicao(cliente);
  }

  function preencherEstadosEdicao(cliente: ClienteCompleto) {
    setEditNome(cliente.nome);
    setEditCpfCnpj(formatarCpfCnpj(cliente.cpf_cnpj));
    setEditTelefone(formatarTelefone(cliente.telefone_whatsapp));
    setEditCep(cliente.cep ? formatarCep(cliente.cep) : '');
    setEditEmail(cliente.email || '');
    setEditOptInLgpd(Boolean(cliente.consentimento_marketing_lgpd));
    setEditAutorizados(
      cliente.pessoas_autorizadas?.map((p) => ({
        nome: p.nome,
        telefone: formatarTelefone(p.telefone),
      })) || []
    );
  }

  async function handleSalvarEdicaoCliente(e: React.FormEvent) {
    e.preventDefault();
    if (!clienteFicha || !podeEditarCliente) return;

    setErroEdicao('');
    setSalvandoEdicao(true);

    const res = await actionAtualizarCliente({
      id: clienteFicha.id,
      nome: editNome,
      cpf_cnpj: editCpfCnpj,
      telefone_whatsapp: editTelefone,
      cep: editCep || undefined,
      email: editEmail || undefined,
      consentimento_marketing_lgpd: editOptInLgpd,
      pessoas_autorizadas: editAutorizados,
    });

    setSalvandoEdicao(false);

    if (!res.ok) {
      setErroEdicao(res.error || 'Erro ao atualizar dados do cliente.');
      return;
    }

    setModoEdicao(false);
    await carregarDados();
  }

  function garantiaEstaAtiva(garantiaAte: string | null) {
    if (!garantiaAte) return false;
    return new Date(garantiaAte).getTime() >= Date.now();
  }

  const termo = busca.toLowerCase().trim();
  const termoNumerico = somenteNumeros(busca);

  const clientesFiltrados = clientes.filter((c) => {
    if (!termo) return true;
    const bateNome = c.nome.toLowerCase().includes(termo);
    const bateDoc = termoNumerico.length > 0 && c.cpf_cnpj.includes(termoNumerico);
    const bateTel = termoNumerico.length > 0 && c.telefone_whatsapp.includes(termoNumerico);
    return bateNome || bateDoc || bateTel;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link
            href="/dashboard/recepcao"
            aria-label="Voltar para Recepção"
            className="p-2 hover:bg-slate-800 rounded-lg transition focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="font-bold text-base sm:text-lg">Base de Clientes e Garantias</h1>
            <p className="text-xs text-slate-400">
              Clique em um cliente para abrir a ficha completa, editar dados ou acionar garantia
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-5">
        {/* Barra de Pesquisa + Botão Minimalista (+) */}
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Buscar cliente por Nome, CPF/CNPJ ou Telefone"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar cliente por Nome, CPF/CNPJ ou Telefone..."
              className="w-full pl-10 pr-4 py-3 bg-slate-900 border border-slate-800 rounded-xl text-sm outline-none focus:border-blue-500 transition"
            />
          </div>

          {podeEditarCliente && (
            <button
              type="button"
              onClick={abrirModalNovoCadastro}
              title="Cadastrar Novo Cliente"
              aria-label="Cadastrar Novo Cliente"
              className="w-12 h-12 shrink-0 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white rounded-xl flex items-center justify-center shadow-lg shadow-blue-950/40 transition focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Lista de Clientes */}
        {carregando ? (
          <p className="text-sm text-slate-400">Carregando base de clientes...</p>
        ) : clientesFiltrados.length === 0 ? (
          <div className="p-10 bg-slate-900 border border-slate-800 rounded-2xl text-center text-sm text-slate-400">
            Nenhum cliente encontrado. Clique no botão <strong>+</strong> acima para cadastrar.
          </div>
        ) : (
          <div className="space-y-2.5">
            {clientesFiltrados.map((c) => {
              const listaOS = c.ordens_servico || [];
              const qtdGarantiasAtivas = listaOS.filter((os) =>
                garantiaEstaAtiva(os.garantia_ate)
              ).length;

              return (
                <div
                  key={c.id}
                  onClick={() => abrirFichaCliente(c)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      abrirFichaCliente(c);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Abrir ficha completa de ${c.nome}`}
                  className="bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-blue-500/40 rounded-2xl p-4 flex items-center justify-between gap-4 cursor-pointer transition group focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-bold text-sm sm:text-base text-white truncate">
                        {c.nome}
                      </h2>
                      {qtdGarantiasAtivas > 0 && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                          {qtdGarantiasAtivas} Garantia{qtdGarantiasAtivas > 1 ? 's' : ''} Ativa
                          {qtdGarantiasAtivas > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-400">
                      CPF/CNPJ: {formatarCpfCnpj(c.cpf_cnpj)} • WhatsApp:{' '}
                      {formatarTelefone(c.telefone_whatsapp)}
                      {listaOS.length > 0 &&
                        ` • ${listaOS.length} equipamento${listaOS.length > 1 ? 's' : ''} registrado${
                          listaOS.length > 1 ? 's' : ''
                        }`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/dashboard/recepcao?clienteId=${c.id}`);
                      }}
                      className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-500/30 rounded-lg text-xs font-semibold transition"
                    >
                      + Nova OS
                    </button>
                    <ChevronRight
                      className="w-5 h-5 text-slate-500 group-hover:text-blue-400 transition"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* ===================================================================== */}
      {/* MODAL 1: CADASTRO COMPLETO DE NOVO CLIENTE (ACIONADO PELO BOTÃO +)    */}
      {/* ===================================================================== */}
      {modalNovoAberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-novo-cliente"
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-blue-400" aria-hidden="true" />
                <h2 id="titulo-modal-novo-cliente" className="font-bold text-base">
                  Cadastrar Novo Cliente
                </h2>
              </div>
              <button
                type="button"
                aria-label="Fechar modal de cadastro"
                onClick={() => setModalNovoAberto(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {erroNovo && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs"
              >
                {erroNovo}
              </div>
            )}

            <form onSubmit={handleSalvarNovoCliente} className="space-y-3.5">
              <div>
                <label htmlFor="novo-cli-nome" className="block text-xs text-slate-400 mb-1">
                  Nome Completo *
                </label>
                <input
                  id="novo-cli-nome"
                  type="text"
                  required
                  value={novoNome}
                  onChange={(e) => setNovoNome(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="novo-cli-cpf" className="block text-xs text-slate-400 mb-1">
                    CPF / CNPJ *
                  </label>
                  <input
                    id="novo-cli-cpf"
                    type="text"
                    required
                    value={novoCpfCnpj}
                    onChange={(e) => setNovoCpfCnpj(formatarCpfCnpj(e.target.value))}
                    placeholder="000.000.000-00"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label htmlFor="novo-cli-tel" className="block text-xs text-slate-400 mb-1">
                    Telefone / WhatsApp *
                  </label>
                  <input
                    id="novo-cli-tel"
                    type="tel"
                    required
                    value={novoTelefone}
                    onChange={(e) => setNovoTelefone(formatarTelefone(e.target.value))}
                    placeholder="(00) 00000-0000"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="novo-cli-cep" className="block text-xs text-slate-400 mb-1">
                    CEP
                  </label>
                  <input
                    id="novo-cli-cep"
                    type="text"
                    value={novoCep}
                    onChange={(e) => setNovoCep(formatarCep(e.target.value))}
                    placeholder="00000-000"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label htmlFor="novo-cli-email" className="block text-xs text-slate-400 mb-1">
                    E-mail (Opcional)
                  </label>
                  <input
                    id="novo-cli-email"
                    type="email"
                    value={novoEmail}
                    onChange={(e) => setNovoEmail(e.target.value)}
                    placeholder="cliente@email.com"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Terceiros Autorizados */}
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">
                    Terceiros Autorizados p/ Retirada ({novosAutorizados.length}/3)
                  </span>
                  {novosAutorizados.length < 3 && (
                    <button
                      type="button"
                      onClick={() =>
                        setNovosAutorizados([...novosAutorizados, { nome: '', telefone: '' }])
                      }
                      className="text-xs text-blue-400 hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Adicionar Pessoa
                    </button>
                  )}
                </div>

                {novosAutorizados.map((aut, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">Autorizado #{idx + 1}</span>
                      <button
                        type="button"
                        aria-label={`Remover autorizado ${idx + 1}`}
                        onClick={() =>
                          setNovosAutorizados(novosAutorizados.filter((_, i) => i !== idx))
                        }
                        className="text-red-400 hover:text-red-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        aria-label={`Nome completo do autorizado ${idx + 1}`}
                        placeholder="Nome completo"
                        value={aut.nome}
                        onChange={(e) => {
                          const copia = [...novosAutorizados];
                          copia[idx].nome = e.target.value;
                          setNovosAutorizados(copia);
                        }}
                        className="px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs"
                      />
                      <input
                        type="tel"
                        required
                        aria-label={`Telefone do autorizado ${idx + 1}`}
                        placeholder="(00) 00000-0000"
                        value={aut.telefone}
                        onChange={(e) => {
                          const copia = [...novosAutorizados];
                          copia[idx].telefone = formatarTelefone(e.target.value);
                          setNovosAutorizados(copia);
                        }}
                        className="px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <label className="flex items-start gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={novoOptInLgpd}
                  onChange={(e) => setNovoOptInLgpd(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-slate-950 text-blue-500"
                />
                <span className="text-[11px] text-slate-400 leading-tight">
                  <strong>LGPD:</strong> Autoriza comunicações pós-garantia e revisões preventivas.
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalNovoAberto(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoNovo}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-xl font-bold text-xs transition"
                >
                  {salvandoNovo ? 'Salvando...' : 'Salvar Cadastro Completo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: FICHA COMPLETA DO CLIENTE (VISUALIZAÇÃO, EDIÇÃO E HISTÓRICO) */}
      {/* ===================================================================== */}
      {clienteFicha && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-ficha-cliente"
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl my-8">
            {/* Cabeçalho da Ficha */}
            <div className="flex items-start justify-between border-b border-slate-800 pb-4 gap-3">
              <div>
                <h2 id="titulo-ficha-cliente" className="font-bold text-lg text-white">
                  {clienteFicha.nome}
                </h2>
                <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                  Cliente desde {new Date(clienteFicha.criado_em).toLocaleDateString('pt-BR')}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {podeEditarCliente && !modoEdicao && (
                  <button
                    type="button"
                    onClick={() => {
                      preencherEstadosEdicao(clienteFicha);
                      setModoEdicao(true);
                    }}
                    className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-500/30 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    Editar Cadastro
                  </button>
                )}

                <button
                  type="button"
                  aria-label="Fechar ficha do cliente"
                  onClick={() => setClienteFicha(null)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {erroEdicao && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs"
              >
                {erroEdicao}
              </div>
            )}

            {/* BLOCO A: MODO VISUALIZAÇÃO OU MODO EDIÇÃO DOS DADOS CADASTRAIS */}
            {!modoEdicao ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" /> CPF / CNPJ
                    </span>
                    <p className="font-semibold text-slate-100 text-sm">
                      {formatarCpfCnpj(clienteFicha.cpf_cnpj)}
                    </p>
                  </div>

                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" /> WhatsApp / Telefone
                    </span>
                    <p className="font-semibold text-slate-100 text-sm">
                      {formatarTelefone(clienteFicha.telefone_whatsapp)}
                    </p>
                  </div>

                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" /> E-mail
                    </span>
                    <p className="font-medium text-slate-200">
                      {clienteFicha.email || 'Não informado'}
                    </p>
                  </div>

                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" /> CEP & Consentimento LGPD
                    </span>
                    <p className="font-medium text-slate-200">
                      CEP: {clienteFicha.cep ? formatarCep(clienteFicha.cep) : 'Não informado'} •{' '}
                      <span
                        className={
                          clienteFicha.consentimento_marketing_lgpd
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                        }
                      >
                        {clienteFicha.consentimento_marketing_lgpd
                          ? 'Opt-in LGPD Ativo'
                          : 'Sem Opt-in Marketing'}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Pessoas Autorizadas */}
                <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl text-xs space-y-2">
                  <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-blue-400" aria-hidden="true" />
                    Terceiros Autorizados para Retirada ({clienteFicha.pessoas_autorizadas?.length || 0}/3)
                  </span>

                  {!clienteFicha.pessoas_autorizadas ||
                  clienteFicha.pessoas_autorizadas.length === 0 ? (
                    <p className="text-slate-500">
                      Nenhuma pessoa adicional autorizada. Retirada exclusiva pelo titular.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {clienteFicha.pessoas_autorizadas.map((aut, idx) => (
                        <li
                          key={idx}
                          className="flex items-center justify-between px-3 py-1.5 bg-slate-900 rounded-lg text-slate-300"
                        >
                          <span className="font-medium text-white">{aut.nome}</span>
                          <span className="text-slate-400">{formatarTelefone(aut.telefone)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              /* FORMULÁRIO DE EDIÇÃO (SOMENTE QUEM POSSUI AUTORIZAÇÃO) */
              <form
                onSubmit={handleSalvarEdicaoCliente}
                className="p-4 bg-slate-950 border border-blue-500/40 rounded-xl space-y-3 text-xs"
              >
                <span className="font-bold text-blue-400 block">
                  Editando Dados Cadastrais do Cliente
                </span>

                <div>
                  <label htmlFor="edit-cli-nome" className="block text-slate-400 mb-1">
                    Nome Completo *
                  </label>
                  <input
                    id="edit-cli-nome"
                    type="text"
                    required
                    value={editNome}
                    onChange={(e) => setEditNome(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="edit-cli-cpf" className="block text-slate-400 mb-1">
                      CPF / CNPJ *
                    </label>
                    <input
                      id="edit-cli-cpf"
                      type="text"
                      required
                      value={editCpfCnpj}
                      onChange={(e) => setEditCpfCnpj(formatarCpfCnpj(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-cli-tel" className="block text-slate-400 mb-1">
                      Telefone / WhatsApp *
                    </label>
                    <input
                      id="edit-cli-tel"
                      type="tel"
                      required
                      value={editTelefone}
                      onChange={(e) => setEditTelefone(formatarTelefone(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="edit-cli-cep" className="block text-slate-400 mb-1">
                      CEP
                    </label>
                    <input
                      id="edit-cli-cep"
                      type="text"
                      value={editCep}
                      onChange={(e) => setEditCep(formatarCep(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-cli-email" className="block text-slate-400 mb-1">
                      E-mail
                    </label>
                    <input
                      id="edit-cli-email"
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm"
                    />
                  </div>
                </div>

                {/* Edição de Terceiros Autorizados */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">
                      Terceiros Autorizados ({editAutorizados.length}/3)
                    </span>
                    {editAutorizados.length < 3 && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditAutorizados([...editAutorizados, { nome: '', telefone: '' }])
                        }
                        className="text-blue-400 hover:underline flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Adicionar
                      </button>
                    )}
                  </div>

                  {editAutorizados.map((aut, idx) => (
                    <div key={idx} className="flex gap-2 items-center">
                      <input
                        type="text"
                        required
                        aria-label={`Nome do autorizado ${idx + 1}`}
                        placeholder="Nome completo"
                        value={aut.nome}
                        onChange={(e) => {
                          const c = [...editAutorizados];
                          c[idx].nome = e.target.value;
                          setEditAutorizados(c);
                        }}
                        className="flex-1 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg"
                      />
                      <input
                        type="tel"
                        required
                        aria-label={`Telefone do autorizado ${idx + 1}`}
                        placeholder="(00) 00000-0000"
                        value={aut.telefone}
                        onChange={(e) => {
                          const c = [...editAutorizados];
                          c[idx].telefone = formatarTelefone(e.target.value);
                          setEditAutorizados(c);
                        }}
                        className="w-36 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg"
                      />
                      <button
                        type="button"
                        aria-label={`Remover autorizado ${idx + 1}`}
                        onClick={() =>
                          setEditAutorizados(editAutorizados.filter((_, i) => i !== idx))
                        }
                        className="text-red-400 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={editOptInLgpd}
                    onChange={(e) => setEditOptInLgpd(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900"
                  />
                  <span className="text-slate-300">
                    Consentimento LGPD ativo para revisões e comunicações pós-garantia
                  </span>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModoEdicao(false)}
                    className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={salvandoEdicao}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg font-bold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    {salvandoEdicao ? 'Salvando...' : 'Salvar Alterações'}
                  </button>
                </div>
              </form>
            )}

            {/* BLOCO B: HISTÓRICO COMPLETO DE EQUIPAMENTOS E STATUS DE GARANTIA */}
            <div className="space-y-2.5 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  Equipamentos Deixados & Garantias ({clienteFicha.ordens_servico?.length || 0})
                </span>

                <button
                  type="button"
                  onClick={() => router.push(`/dashboard/recepcao?clienteId=${clienteFicha.id}`)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition"
                >
                  + Abrir Nova OS para este Cliente
                </button>
              </div>

              {!clienteFicha.ordens_servico || clienteFicha.ordens_servico.length === 0 ? (
                <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-500 text-center">
                  Nenhum equipamento deixado por este cliente até o momento.
                </div>
              ) : (
                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                  {clienteFicha.ordens_servico.map((os) => {
                    const emGarantia = garantiaEstaAtiva(os.garantia_ate);

                    return (
                      <div
                        key={os.id}
                        className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-white">
                              OS #{os.numero_os} — {os.equipamento_tipo} ({os.marca_modelo})
                            </span>
                            <span className="px-2 py-0.5 text-[10px] rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                              {LABELS_STATUS_OS[os.status]}
                            </span>
                          </div>

                          <p className="text-slate-400">
                            Entrada: {new Date(os.criado_em).toLocaleDateString('pt-BR')}
                            {os.numero_serie ? ` • Série/IMEI: ${os.numero_serie}` : ''}
                            {` • Total: R$ ${Number(os.valor_total).toFixed(2)}`}
                          </p>

                          <p className="text-slate-300">
                            <strong>Defeito relatado:</strong> {os.defeito_relatado}
                          </p>

                          {os.garantia_ate ? (
                            emGarantia ? (
                              <p className="text-emerald-400 font-semibold flex items-center gap-1 pt-0.5">
                                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                Em Garantia até {new Date(os.garantia_ate).toLocaleDateString('pt-BR')}
                              </p>
                            ) : (
                              <p className="text-slate-500 flex items-center gap-1 pt-0.5">
                                <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                                Garantia expirada em{' '}
                                {new Date(os.garantia_ate).toLocaleDateString('pt-BR')}
                              </p>
                            )
                          ) : (
                            <p className="text-slate-500 pt-0.5">
                              Sem garantia vinculada (OS em andamento ou cancelada)
                            </p>
                          )}
                        </div>

                        {emGarantia && (
                          <button
                            type="button"
                            onClick={() =>
                              router.push(
                                `/dashboard/recepcao?clienteId=${clienteFicha.id}&garantiaOsId=${os.id}`
                              )
                            }
                            className="px-3 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 transition"
                          >
                            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                            Acionar Garantia
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
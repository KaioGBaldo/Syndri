'use client';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { CargoUsuario, LABELS_STATUS_OS } from '@/lib/types';
import {
  formatarCep,
  formatarCpfCnpj,
  formatarTelefone,
  somenteNumeros,
} from '@/lib/mascaras';
import { baixarPdfOS, DadosPdfOS } from '@/lib/gerarPdfOs';
import { ModalDetalhesOS } from '@/components/ModalDetalhesOS';
import {
  ModalChecklistEntrada,
  DadosChecklistCompleto,
} from '@/components/ModalChecklistEntrada';
import { actionAbrirOrdemServico } from '@/actions/recepcao.actions';
import {
  ArrowLeft,
  PlusCircle,
  ShieldCheck,
  Smartphone,
  Search,
  UserPlus,
  Users,
  ListFilter,
  Plus,
  Trash2,
  X,
  ChevronRight,
  ClipboardCheck,
} from 'lucide-react';

interface PessoaAutorizada {
  nome: string;
  telefone: string;
}

interface ClienteBusca {
  id: string;
  nome: string;
  cpf_cnpj: string;
  telefone_whatsapp: string;
  pessoas_autorizadas: PessoaAutorizada[];
  ordens_servico?: {
    id: string;
    numero_os: number;
    equipamento_tipo: string;
    marca_modelo: string;
    numero_serie: string | null;
    garantia_ate: string | null;
  }[];
}

const COLUNAS_RESUMO_OS = `
  id,
  numero_os,
  criado_em,
  status,
  equipamento_tipo,
  marca_modelo,
  numero_serie,
  defeito_relatado,
  checklist_entrada,
  valor_servicos,
  valor_pecas_cliente,
  valor_total,
  laudo_tecnico_publico,
  observacoes_cliente,
  garantia_ate,
  os_origem_garantia_id,
  retirado_por_nome,
  retirado_por_contato,
  motivo_cancelamento,
  cancelado_em,
  token_consulta,
  empresa:empresas(nome_fantasia, cnpj, telefone_whatsapp),
  cliente:clientes(nome, cpf_cnpj, telefone_whatsapp, pessoas_autorizadas),
  cancelador:perfis_usuarios!ordens_servico_cancelado_por_id_fkey(nome)
`;

function RecepcaoConteudo() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const preClienteId = searchParams.get('clienteId');
  const preGarantiaOsId = searchParams.get('garantiaOsId');

  const [cargoUsuario, setCargoUsuario] = useState<CargoUsuario>('CAIXA');
  const [ordensRecentes, setOrdensRecentes] = useState<DadosPdfOS[]>([]);
  const [osModalSelecionada, setOsModalSelecionada] = useState<DadosPdfOS | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState('');

  // Controle dos Modais
  const [modalCriarAberto, setModalCriarAberto] = useState(false);
  const [modalChecklistAberto, setModalChecklistAberto] = useState(false);

  // Busca ou Cadastro Rápido de Cliente
  const [modoNovoCliente, setModoNovoCliente] = useState(false);
  const [termoBuscaCliente, setTermoBuscaCliente] = useState('');
  const [resultadosClientes, setResultadosClientes] = useState<ClienteBusca[]>([]);
  const [clienteSelecionado, setClienteSelecionado] = useState<ClienteBusca | null>(null);
  const [garantiaSelecionadaId, setGarantiaSelecionadaId] = useState<string>('');

  // Campos Cadastro Rápido Inline
  const [novoNome, setNovoNome] = useState('');
  const [novoCpf, setNovoCpf] = useState('');
  const [novoTel, setNovoTel] = useState('');
  const [novoCep, setNovoCep] = useState('');
  const [novoEmail, setNovoEmail] = useState('');
  const [novosAutorizados, setNovosAutorizados] = useState<PessoaAutorizada[]>([]);
  const [optInLgpd, setOptInLgpd] = useState(false);

  // Equipamento, Checklist Estruturado e Defeito
  const [tipoEquipamento, setTipoEquipamento] = useState('');
  const [marcaModelo, setMarcaModelo] = useState('');
  const [numeroSerie, setNumeroSerie] = useState('');
  const [senhaTemp, setSenhaTemp] = useState('');
  const [checklistConcluido, setChecklistConcluido] = useState<DadosChecklistCompleto | null>(null);
  const [defeitoRelatado, setDefeitoRelatado] = useState('');

  async function inicializar() {
    setCarregando(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data: perfil } = await supabase
      .from('perfis_usuarios')
      .select('cargo')
      .eq('id', user.id)
      .single();

    if (perfil) {
      setCargoUsuario(perfil.cargo as CargoUsuario);
      await carregar5Recentes();

      if (preClienteId) {
        const { data: cli } = await supabase
          .from('clientes')
          .select(
            'id, nome, cpf_cnpj, telefone_whatsapp, pessoas_autorizadas, ordens_servico(id, numero_os, equipamento_tipo, marca_modelo, numero_serie, garantia_ate)'
          )
          .eq('id', preClienteId)
          .single();

        if (cli) {
          const clienteObj = cli as unknown as ClienteBusca;
          setClienteSelecionado(clienteObj);
          setModalCriarAberto(true);
          if (preGarantiaOsId) {
            selecionarGarantiaParaOS(clienteObj, preGarantiaOsId);
          }
        }
      }
    }
    setCarregando(false);
  }

  async function carregar5Recentes() {
    const { data } = await supabase
      .from('ordens_servico')
      .select(COLUNAS_RESUMO_OS)
      .order('criado_em', { ascending: false })
      .limit(5);

    if (data) {
      setOrdensRecentes(data as unknown as DadosPdfOS[]);
    }
  }

  useEffect(() => {
    inicializar();
  }, []);

  useEffect(() => {
    async function buscarClientes() {
      const limpo = termoBuscaCliente.trim();
      if (limpo.length < 2) {
        setResultadosClientes([]);
        return;
      }

      const nums = somenteNumeros(limpo);
      let query = supabase
        .from('clientes')
        .select(
          'id, nome, cpf_cnpj, telefone_whatsapp, pessoas_autorizadas, ordens_servico(id, numero_os, equipamento_tipo, marca_modelo, numero_serie, garantia_ate)'
        )
        .limit(5);

      if (nums.length >= 3) {
        query = query.or(
          `cpf_cnpj.ilike.%${nums}%,telefone_whatsapp.ilike.%${nums}%,nome.ilike.%${limpo}%`
        );
      } else {
        query = query.ilike('nome', `%${limpo}%`);
      }

      const { data } = await query;
      if (data) setResultadosClientes(data as unknown as ClienteBusca[]);
    }

    const timer = setTimeout(buscarClientes, 300);
    return () => clearTimeout(timer);
  }, [termoBuscaCliente]);

  function selecionarGarantiaParaOS(cliente: ClienteBusca, osId: string) {
    setGarantiaSelecionadaId(osId);
    const osAntiga = cliente.ordens_servico?.find((o) => o.id === osId);
    if (osAntiga) {
      setTipoEquipamento(osAntiga.equipamento_tipo);
      setMarcaModelo(osAntiga.marca_modelo);
      setNumeroSerie(osAntiga.numero_serie || '');
    }
  }

  function resetarFormularioModal() {
    setErroForm('');
    setTipoEquipamento('');
    setMarcaModelo('');
    setNumeroSerie('');
    setSenhaTemp('');
    setChecklistConcluido(null);
    setDefeitoRelatado('');
    setGarantiaSelecionadaId('');
    setClienteSelecionado(null);
    setModoNovoCliente(false);
    setNovoNome('');
    setNovoCpf('');
    setNovoTel('');
    setNovoCep('');
    setNovoEmail('');
    setNovosAutorizados([]);
    setOptInLgpd(false);
  }

  async function handleAbrirOS(e: React.FormEvent) {
    e.preventDefault();
    setErroForm('');

    if (!checklistConcluido) {
      setErroForm('É obrigatório realizar o Checklist Técnico de Entrada antes de finalizar a OS.');
      return;
    }

    setSalvando(true);

    const payload = {
      cliente_id: !modoNovoCliente ? clienteSelecionado?.id : undefined,
      novo_cliente: modoNovoCliente
        ? {
            nome: novoNome,
            cpf_cnpj: novoCpf,
            telefone_whatsapp: novoTel,
            cep: novoCep || undefined,
            email: novoEmail || undefined,
            consentimento_marketing_lgpd: optInLgpd,
            pessoas_autorizadas: novosAutorizados,
          }
        : undefined,
      os_origem_garantia_id: garantiaSelecionadaId || null,
      equipamento_tipo: tipoEquipamento,
      marca_modelo: marcaModelo,
      numero_serie: numeroSerie || null,
      senha_aparelho_temp: senhaTemp || null,
      checklist_entrada: checklistConcluido,
      defeito_relatado: defeitoRelatado,
    };

    const res = await actionAbrirOrdemServico(payload);
    setSalvando(false);

    if (!res.ok || !res.os) {
      setErroForm(res.error || 'Falha ao abrir Ordem de Serviço.');
      return;
    }

    baixarPdfOS(res.os as unknown as DadosPdfOS);
    resetarFormularioModal();
    setModalCriarAberto(false);
    await carregar5Recentes();
  }

  const garantiasAtivasDoCliente =
    clienteSelecionado?.ordens_servico?.filter(
      (o) => o.garantia_ate && new Date(o.garantia_ate).getTime() >= Date.now()
    ) || [];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link
            href="/dashboard"
            aria-label="Voltar ao painel principal"
            className="p-2 hover:bg-slate-800 rounded-lg transition focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="font-bold text-base sm:text-lg">Recepção e Atendimento</h1>
            <p className="text-xs text-slate-400">
              Abertura de OS, consulta de clientes e acompanhamento recente
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        {/* Barra de Ações Centralizada */}
        <nav aria-label="Ações da Recepção" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              resetarFormularioModal();
              setModalCriarAberto(true);
            }}
            className="p-4 bg-emerald-600 hover:bg-emerald-500 rounded-2xl font-bold text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-emerald-950/50 transition focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            <PlusCircle className="w-5 h-5" aria-hidden="true" />
            Abrir Nova OS
          </button>

          <Link
            href="/dashboard/recepcao/clientes"
            className="p-4 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2.5 transition focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <Users className="w-5 h-5 text-cyan-400" aria-hidden="true" />
            Cadastro de Clientes
          </Link>

          <Link
            href="/dashboard/recepcao/ordens"
            className="p-4 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2.5 transition focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <ListFilter className="w-5 h-5 text-blue-400" aria-hidden="true" />
            Todas as OS
          </Link>
        </nav>

        {/* Últimas 5 Ordens de Serviço */}
        <section aria-labelledby="titulo-ultimas-os" className="space-y-3">
          <h2
            id="titulo-ultimas-os"
            className="font-bold text-sm text-slate-400 uppercase tracking-wider flex items-center gap-2"
          >
            <Smartphone className="w-4 h-4 text-blue-400" aria-hidden="true" />
            Últimas 5 Ordens de Serviço (Clique para abrir detalhes)
          </h2>

          {carregando ? (
            <p className="text-sm text-slate-400">Carregando...</p>
          ) : ordensRecentes.length === 0 ? (
            <div className="p-10 bg-slate-900 border border-slate-800 rounded-2xl text-center text-sm text-slate-400">
              Nenhuma Ordem de Serviço registrada ainda. Clique em{' '}
              <strong>Abrir Nova OS</strong> acima para começar.
            </div>
          ) : (
            <div className="space-y-2.5">
              {ordensRecentes.map((os) => (
                <button
                  key={os.id}
                  type="button"
                  onClick={() => setOsModalSelecionada(os)}
                  className="w-full text-left p-4 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-blue-500/40 rounded-2xl flex items-center justify-between gap-4 transition group focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-white">OS #{os.numero_os}</span>
                      {os.os_origem_garantia_id && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-400">
                          GARANTIA
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 text-[11px] rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                        {LABELS_STATUS_OS[os.status]}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-200">
                      {os.equipamento_tipo} • {os.marca_modelo}
                    </p>
                    <p className="text-xs text-slate-400">
                      Cliente: {os.cliente?.nome} • Aberta em{' '}
                      {new Date(os.criado_em).toLocaleDateString('pt-BR')}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-slate-300 hidden sm:block">
                      R$ {Number(os.valor_total).toFixed(2)}
                    </span>
                    <ChevronRight
                      className="w-5 h-5 text-slate-500 group-hover:text-blue-400 transition"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* MODAL PRINCIPAL DE ABERTURA DE NOVA OS */}
      {modalCriarAberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-nova-os"
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-emerald-400" aria-hidden="true" />
                <h2 id="titulo-modal-nova-os" className="font-bold text-base">
                  Nova Ordem de Serviço
                </h2>
              </div>
              <button
                type="button"
                aria-label="Fechar janela de abertura de OS"
                onClick={() => setModalCriarAberto(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {erroForm && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs"
              >
                {erroForm}
              </div>
            )}

            <form onSubmit={handleAbrirOS} className="space-y-4">
              {/* 1. Identificação do Cliente */}
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-slate-300">
                  1. Identificação do Cliente
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setModoNovoCliente(!modoNovoCliente);
                    setClienteSelecionado(null);
                  }}
                  className="text-xs text-blue-400 hover:underline flex items-center gap-1"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  {modoNovoCliente ? 'Buscar cliente existente' : 'Cadastro rápido de cliente'}
                </button>
              </div>

              {!modoNovoCliente ? (
                <div className="space-y-2 p-3.5 bg-slate-950 border border-slate-800 rounded-xl">
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-slate-500 absolute left-3 top-2.5"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      aria-label="Buscar cliente por nome, CPF ou telefone"
                      value={termoBuscaCliente}
                      onChange={(e) => setTermoBuscaCliente(e.target.value)}
                      placeholder="Buscar por nome, CPF ou telefone..."
                      className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs outline-none focus:border-emerald-500"
                    />
                  </div>

                  {resultadosClientes.length > 0 && !clienteSelecionado && (
                    <div className="border border-slate-800 rounded-lg divide-y divide-slate-800 bg-slate-900">
                      {resultadosClientes.map((cli) => (
                        <button
                          key={cli.id}
                          type="button"
                          onClick={() => {
                            setClienteSelecionado(cli);
                            setResultadosClientes([]);
                            setTermoBuscaCliente('');
                          }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-slate-800 transition"
                        >
                          <span className="font-bold text-white block">{cli.nome}</span>
                          <span className="text-slate-400">
                            CPF: {formatarCpfCnpj(cli.cpf_cnpj)} • Tel:{' '}
                            {formatarTelefone(cli.telefone_whatsapp)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {clienteSelecionado && (
                    <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-xs flex items-center justify-between">
                      <div>
                        <span className="font-bold text-emerald-400 block">
                          {clienteSelecionado.nome}
                        </span>
                        <span className="text-slate-300">
                          CPF: {formatarCpfCnpj(clienteSelecionado.cpf_cnpj)} •{' '}
                          {formatarTelefone(clienteSelecionado.telefone_whatsapp)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setClienteSelecionado(null);
                          setGarantiaSelecionadaId('');
                        }}
                        className="text-slate-400 hover:text-white underline"
                      >
                        Trocar
                      </button>
                    </div>
                  )}

                  {garantiasAtivasDoCliente.length > 0 && (
                    <div className="pt-2">
                      <label
                        htmlFor="select-garantia-os"
                        className="block text-xs text-amber-400 font-medium mb-1"
                      >
                        Garantia ativa detectada! Vincular a uma garantia aberta?
                      </label>
                      <select
                        id="select-garantia-os"
                        value={garantiaSelecionadaId}
                        onChange={(e) =>
                          selecionarGarantiaParaOS(clienteSelecionado!, e.target.value)
                        }
                        className="w-full px-3 py-2 bg-slate-900 border border-amber-500/40 rounded-lg text-xs"
                      >
                        <option value="">Não — Novo serviço normal</option>
                        {garantiasAtivasDoCliente.map((g) => (
                          <option key={g.id} value={g.id}>
                            OS #{g.numero_os} ({g.marca_modelo}) — Garantia até{' '}
                            {new Date(g.garantia_ate!).toLocaleDateString('pt-BR')}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 p-3.5 bg-slate-950 border border-blue-500/30 rounded-xl">
                  <input
                    type="text"
                    required
                    aria-label="Nome completo do cliente"
                    placeholder="Nome Completo *"
                    value={novoNome}
                    onChange={(e) => setNovoNome(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      aria-label="CPF ou CNPJ"
                      placeholder="CPF / CNPJ *"
                      value={novoCpf}
                      onChange={(e) => setNovoCpf(formatarCpfCnpj(e.target.value))}
                      className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs"
                    />
                    <input
                      type="tel"
                      required
                      aria-label="Telefone ou WhatsApp"
                      placeholder="Telefone / WhatsApp *"
                      value={novoTel}
                      onChange={(e) => setNovoTel(formatarTelefone(e.target.value))}
                      className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      aria-label="CEP"
                      placeholder="CEP"
                      value={novoCep}
                      onChange={(e) => setNovoCep(formatarCep(e.target.value))}
                      className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs"
                    />
                    <input
                      type="email"
                      aria-label="E-mail"
                      placeholder="E-mail (Opcional)"
                      value={novoEmail}
                      onChange={(e) => setNovoEmail(e.target.value)}
                      className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs"
                    />
                  </div>

                  {/* Autorizados para retirada */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center text-[11px] text-slate-400">
                      <span>Autorizados p/ Retirada ({novosAutorizados.length}/3)</span>
                      {novosAutorizados.length < 3 && (
                        <button
                          type="button"
                          onClick={() =>
                            setNovosAutorizados([...novosAutorizados, { nome: '', telefone: '' }])
                          }
                          className="text-blue-400 hover:underline flex items-center gap-0.5"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" /> Adicionar
                        </button>
                      )}
                    </div>
                    {novosAutorizados.map((aut, i) => (
                      <div key={i} className="flex gap-1.5 items-center">
                        <input
                          type="text"
                          required
                          aria-label={`Nome do autorizado ${i + 1}`}
                          placeholder="Nome completo"
                          value={aut.nome}
                          onChange={(e) => {
                            const c = [...novosAutorizados];
                            c[i].nome = e.target.value;
                            setNovosAutorizados(c);
                          }}
                          className="flex-1 px-2 py-1.5 bg-slate-900 border border-slate-800 rounded text-xs"
                        />
                        <input
                          type="tel"
                          required
                          aria-label={`Telefone do autorizado ${i + 1}`}
                          placeholder="Telefone"
                          value={aut.telefone}
                          onChange={(e) => {
                            const c = [...novosAutorizados];
                            c[i].telefone = formatarTelefone(e.target.value);
                            setNovosAutorizados(c);
                          }}
                          className="w-32 px-2 py-1.5 bg-slate-900 border border-slate-800 rounded text-xs"
                        />
                        <button
                          type="button"
                          aria-label={`Remover autorizado ${i + 1}`}
                          onClick={() =>
                            setNovosAutorizados(novosAutorizados.filter((_, idx) => idx !== i))
                          }
                          className="text-red-400 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <label className="flex items-start gap-2 text-[11px] text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={optInLgpd}
                      onChange={(e) => setOptInLgpd(e.target.checked)}
                      className="mt-0.5 rounded border-slate-700 bg-slate-900"
                    />
                    <span>Opt-in LGPD: Autoriza contato pós-garantia para revisões/ofertas.</span>
                  </label>
                </div>
              )}

              {/* 2. Identificação do Equipamento */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="input-equipamento-tipo"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    Tipo de Equipamento *
                  </label>
                  <input
                    id="input-equipamento-tipo"
                    type="text"
                    required
                    list="sugestoes-equipamentos"
                    value={tipoEquipamento}
                    onChange={(e) => {
                      setTipoEquipamento(e.target.value);
                      if (checklistConcluido) setChecklistConcluido(null);
                    }}
                    placeholder="Selecione ou digite..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs outline-none focus:border-emerald-500"
                  />
                  <datalist id="sugestoes-equipamentos">
                    <option value="Smartphone" />
                    <option value="iPhone" />
                    <option value="Xiaomi / Android" />
                    <option value="iPad / Tablet" />
                    <option value="Console / Videogame" />
                    <option value="Notebook" />
                    <option value="Computador / PC" />
                    <option value="Placa de Vídeo" />
                    <option value="Monitor / TV" />
                  </datalist>
                </div>
                <div>
                  <label htmlFor="input-marca-modelo" className="block text-xs text-slate-400 mb-1">
                    Marca e Modelo *
                  </label>
                  <input
                    id="input-marca-modelo"
                    type="text"
                    required
                    value={marcaModelo}
                    onChange={(e) => setMarcaModelo(e.target.value)}
                    placeholder="Ex: iPhone 14 Pro Max / PS5"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="input-numero-serie" className="block text-xs text-slate-400 mb-1">
                    Nº de Série / IMEI
                  </label>
                  <input
                    id="input-numero-serie"
                    type="text"
                    value={numeroSerie}
                    onChange={(e) => setNumeroSerie(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="input-senha-temp" className="block text-xs text-slate-400 mb-1">
                    Senha Temporária (LGPD)
                  </label>
                  <input
                    id="input-senha-temp"
                    type="text"
                    value={senhaTemp}
                    onChange={(e) => setSenhaTemp(e.target.value)}
                    placeholder="Excluída na saída"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs"
                  />
                </div>
              </div>

              {/* 3. Acionador do Sub-Modal de Checklist Técnico */}
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-slate-200 block">
                      Checklist Técnico de Entrada *
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {checklistConcluido
                        ? checklistConcluido.aparelho_liga
                          ? `Concluído (${checklistConcluido.categoria_detectada}) • ${
                              Object.keys(checklistConcluido.testes_funcionais).length
                            } itens verificados`
                          : 'Concluído • Aparelho não liga (triagem rápida)'
                        : tipoEquipamento.trim()
                        ? 'Clique ao lado para iniciar os testes específicos'
                        : 'Informe o tipo de equipamento acima para liberar'}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!tipoEquipamento.trim()}
                    onClick={() => setModalChecklistAberto(true)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-40 ${
                      checklistConcluido
                        ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/40'
                        : 'bg-blue-600 hover:bg-blue-500 text-white'
                    }`}
                  >
                    <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                    {checklistConcluido ? 'Revisar Checklist' : 'Iniciar Checklist'}
                  </button>
                </div>

                {/* Defeito Final Relatado (Liberado após concluir o Checklist) */}
                {checklistConcluido && (
                  <div className="pt-3 border-t border-slate-800/80">
                    <label
                      htmlFor="textarea-defeito-final"
                      className="block text-xs text-slate-300 font-medium mb-1"
                    >
                      Defeito Final Relatado pelo Cliente *
                    </label>
                    <textarea
                      id="textarea-defeito-final"
                      required
                      rows={2}
                      value={defeitoRelatado}
                      onChange={(e) => setDefeitoRelatado(e.target.value)}
                      placeholder="Descreva o problema informado pelo cliente..."
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs outline-none focus:border-emerald-500"
                    />
                  </div>
                )}
              </div>

              {checklistConcluido && (
                <button
                  type="submit"
                  disabled={salvando}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  {salvando
                    ? 'Gerando OS e PDF...'
                    : 'Finalizar Entrada, Baixar PDF e Enviar p/ Bancada'}
                </button>
              )}
            </form>
          </div>
        </div>
      )}

      {/* SUB-MODAL WIZARD DE CHECKLIST INTELIGENTE */}
      {modalChecklistAberto && (
        <ModalChecklistEntrada
          tipoEquipamento={tipoEquipamento}
          marcaModelo={marcaModelo}
          dadosIniciais={checklistConcluido}
          onClose={() => setModalChecklistAberto(false)}
          onConcluir={(dados) => {
            setChecklistConcluido(dados);
            setModalChecklistAberto(false);
          }}
        />
      )}

      {/* MODAL UNIVERSAL DE DETALHES DA OS */}
      {osModalSelecionada && (
        <ModalDetalhesOS
          os={osModalSelecionada}
          cargoUsuario={cargoUsuario}
          onClose={() => setOsModalSelecionada(null)}
          onAtualizado={carregar5Recentes}
        />
      )}
    </div>
  );
}

export default function RecepcaoPage() {
  return (
    <Suspense fallback={<div className="p-8 text-slate-400 text-sm">Carregando recepção...</div>}>
      <RecepcaoConteudo />
    </Suspense>
  );
}
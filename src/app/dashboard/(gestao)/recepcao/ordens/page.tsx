'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import {
  CargoUsuario,
  LABELS_STATUS_OS,
  STATUS_OS_ENCERRADOS,
  StatusOS,
} from '@/lib/types';
import { formatarCpfCnpj, somenteNumeros } from '@/lib/mascaras';
import { DadosPdfOS } from '@/lib/gerarPdfOs';
import { ModalDetalhesOS } from '@/components/ModalDetalhesOS';
import {
  ArrowLeft,
  Search,
  Filter,
  Calendar,
  ChevronRight,
  X,
  Smartphone,
  ShieldCheck,
  Clock,
  Ban,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';

const COLUNAS_LISTAGEM_OS = `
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

function obterBadgeStatus(status: StatusOS): string {
  if (status === 'CANCELADA') {
    return 'bg-red-500/15 text-red-400 border-red-500/30';
  }
  if (status === 'CONCLUIDO_ENTREGUE' || status === 'ENTREGUE_EM_GARANTIA') {
    return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  }
  if (status === 'PRONTO_AGUARDANDO_RETIRADA') {
    return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30';
  }
  if (status === 'DEVOLUCAO_SEM_REPARO') {
    return 'bg-orange-500/15 text-orange-400 border-orange-500/30';
  }
  if (
    status === 'ORCAMENTO_AGUARDANDO_CLIENTE' ||
    status === 'COMPRAS_AGUARDANDO_PECA'
  ) {
    return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
  }
  return 'bg-blue-500/15 text-blue-400 border-blue-500/30';
}

export default function TodasOrdensPage() {
  const supabase = createClient();

  const [cargoUsuario, setCargoUsuario] = useState<CargoUsuario>('CAIXA');
  const [ordens, setOrdens] = useState<DadosPdfOS[]>([]);
  const [osSelecionada, setOsSelecionada] = useState<DadosPdfOS | null>(null);
  const [carregando, setCarregando] = useState(true);

  // Estados de Filtro
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<string>('TODOS');
  const [dataInicio, setDataInicio] = useState<string>('');
  const [dataFim, setDataFim] = useState<string>('');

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
      .from('ordens_servico')
      .select(COLUNAS_LISTAGEM_OS)
      .order('criado_em', { ascending: false })
      .limit(200);

    if (data) {
      setOrdens(data as unknown as DadosPdfOS[]);
    }
    setCarregando(false);
  }

  useEffect(() => {
    carregarDados();
  }, []);

  function aplicarAtalhoPeriodo(diasAtras: number | 'MES') {
    const hoje = new Date();
    const fimFormatado = hoje.toISOString().split('T')[0];

    if (diasAtras === 'MES') {
      const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
      setDataInicio(inicioMes.toISOString().split('T')[0]);
      setDataFim(fimFormatado);
      return;
    }

    const inicio = new Date();
    inicio.setDate(hoje.getDate() - diasAtras);
    setDataInicio(inicio.toISOString().split('T')[0]);
    setDataFim(fimFormatado);
  }

  function limparTodosFiltros() {
    setBusca('');
    setFiltroStatus('TODOS');
    setDataInicio('');
    setDataFim('');
  }

  const ordensFiltradas = useMemo(() => {
    const termo = busca.toLowerCase().trim();
    const termoNum = somenteNumeros(busca);

    const inicioTimestamp = dataInicio
      ? new Date(`${dataInicio}T00:00:00`).getTime()
      : null;
    const fimTimestamp = dataFim
      ? new Date(`${dataFim}T23:59:59.999`).getTime()
      : null;

    return ordens.filter((os) => {
      // 1. Filtro por Status
      if (filtroStatus === 'ABERTAS') {
        if (STATUS_OS_ENCERRADOS.includes(os.status as StatusOS)) {
          return false;
        }
      } else if (filtroStatus !== 'TODOS' && os.status !== filtroStatus) {
        return false;
      }

      // 2. Filtro por Intervalo de Datas (Data de Abertura)
      const criadoEmMs = new Date(os.criado_em).getTime();
      if (inicioTimestamp !== null && criadoEmMs < inicioTimestamp) {
        return false;
      }
      if (fimTimestamp !== null && criadoEmMs > fimTimestamp) {
        return false;
      }

      // 3. Filtro por Texto / Número da OS / CPF / Equipamento
      if (!termo) return true;

      const bateNumero = String(os.numero_os).includes(termo.replace('#', ''));
      const bateCliente = os.cliente?.nome?.toLowerCase().includes(termo);
      const bateDoc =
        termoNum.length > 0 && os.cliente?.cpf_cnpj?.includes(termoNum);
      const bateEquip =
        os.equipamento_tipo.toLowerCase().includes(termo) ||
        os.marca_modelo.toLowerCase().includes(termo);
      const bateSerie = os.numero_serie?.toLowerCase().includes(termo);

      return Boolean(
        bateNumero || bateCliente || bateDoc || bateEquip || bateSerie
      );
    });
  }, [ordens, busca, filtroStatus, dataInicio, dataFim]);

  const metricas = useMemo(() => {
    let abertas = 0;
    let entregues = 0;
    let canceladas = 0;

    ordensFiltradas.forEach((os) => {
      if (os.status === 'CANCELADA') canceladas++;
      else if (
        os.status === 'CONCLUIDO_ENTREGUE' ||
        os.status === 'ENTREGUE_EM_GARANTIA'
      )
        entregues++;
      else abertas++;
    });

    return {
      total: ordensFiltradas.length,
      abertas,
      entregues,
      canceladas,
    };
  }, [ordensFiltradas]);

  const possuiFiltroAtivo =
    busca.trim() !== '' ||
    filtroStatus !== 'TODOS' ||
    dataInicio !== '' ||
    dataFim !== '';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      {/* Cabeçalho Fixo */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/recepcao"
              aria-label="Voltar para Recepção"
              className="p-2 hover:bg-slate-800 rounded-lg transition focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="font-bold text-base sm:text-lg">
                Histórico Geral de Ordens de Serviço
              </h1>
              <p className="text-xs text-slate-400">
                Filtre por período, status ou cliente e clique na OS para ver todos os detalhes
              </p>
            </div>
          </div>

          {possuiFiltroAtivo && (
            <button
              type="button"
              onClick={limparTodosFiltros}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Limpar Filtros
            </button>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        {/* Painel de Filtros Avançados */}
        <section
          aria-label="Filtros de Ordens de Serviço"
          className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Busca Textual */}
            <div className="lg:col-span-5 relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-3"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Buscar por número da OS, cliente, CPF, equipamento ou série"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Nº OS, Cliente, CPF, Equipamento ou IMEI..."
                className="w-full pl-10 pr-8 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs sm:text-sm outline-none focus:border-blue-500 transition"
              />
              {busca && (
                <button
                  type="button"
                  aria-label="Limpar texto da busca"
                  onClick={() => setBusca('')}
                  className="absolute right-2.5 top-2.5 text-slate-500 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Seletor de Status */}
            <div className="lg:col-span-3 relative">
              <Filter
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-3"
                aria-hidden="true"
              />
              <select
                aria-label="Filtrar por status da OS"
                value={filtroStatus}
                onChange={(e) => setFiltroStatus(e.target.value)}
                className="w-full pl-10 pr-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs sm:text-sm outline-none focus:border-blue-500 transition"
              >
                <option value="TODOS">Todos os Status</option>
                <option value="ABERTAS">Somente Em Andamento</option>
                {(Object.keys(LABELS_STATUS_OS) as StatusOS[]).map((st) => (
                  <option key={st} value={st}>
                    {LABELS_STATUS_OS[st]}
                  </option>
                ))}
              </select>
            </div>

            {/* Filtro de Datas (De / Até) */}
            <div className="lg:col-span-4 grid grid-cols-2 gap-2">
              <div className="relative">
                <label htmlFor="filtro-data-inicio" className="sr-only">
                  Data Inicial
                </label>
                <input
                  id="filtro-data-inicio"
                  type="date"
                  value={dataInicio}
                  max={dataFim || undefined}
                  onChange={(e) => setDataInicio(e.target.value)}
                  title="Data inicial de abertura"
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 outline-none focus:border-blue-500 transition [color-scheme:dark]"
                />
              </div>
              <div className="relative">
                <label htmlFor="filtro-data-fim" className="sr-only">
                  Data Final
                </label>
                <input
                  id="filtro-data-fim"
                  type="date"
                  value={dataFim}
                  min={dataInicio || undefined}
                  onChange={(e) => setDataFim(e.target.value)}
                  title="Data final de abertura"
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 outline-none focus:border-blue-500 transition [color-scheme:dark]"
                />
              </div>
            </div>
          </div>

          {/* Atalhos Rápidos de Período */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-400 flex items-center gap-1 mr-1">
                <Calendar className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                Período rápido:
              </span>
              <button
                type="button"
                onClick={() => aplicarAtalhoPeriodo(0)}
                className="px-2.5 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-300 transition"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => aplicarAtalhoPeriodo(7)}
                className="px-2.5 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-300 transition"
              >
                Últimos 7 dias
              </button>
              <button
                type="button"
                onClick={() => aplicarAtalhoPeriodo('MES')}
                className="px-2.5 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-300 transition"
              >
                Este Mês
              </button>
              {(dataInicio || dataFim) && (
                <button
                  type="button"
                  onClick={() => {
                    setDataInicio('');
                    setDataFim('');
                  }}
                  className="px-2 py-1 text-red-400 hover:underline"
                >
                  Limpar datas
                </button>
              )}
            </div>

            <span className="text-slate-400">
              Exibindo <strong className="text-white">{metricas.total}</strong> de{' '}
              {ordens.length} registros
            </span>
          </div>
        </section>

        {/* Cards Resumo do Filtro Atual */}
        <section
          aria-label="Resumo quantitativo das OS filtradas"
          className="grid grid-cols-2 sm:grid-cols-4 gap-3"
        >
          <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-400 block">Total Filtrado</span>
              <span className="text-lg font-bold text-white">{metricas.total}</span>
            </div>
            <Smartphone className="w-5 h-5 text-slate-500" aria-hidden="true" />
          </div>

          <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-400 block">Em Andamento</span>
              <span className="text-lg font-bold text-blue-400">{metricas.abertas}</span>
            </div>
            <Clock className="w-5 h-5 text-blue-400/60" aria-hidden="true" />
          </div>

          <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-400 block">Concluídas / Entregues</span>
              <span className="text-lg font-bold text-emerald-400">{metricas.entregues}</span>
            </div>
            <CheckCircle2 className="w-5 h-5 text-emerald-400/60" aria-hidden="true" />
          </div>

          <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-400 block">Canceladas</span>
              <span className="text-lg font-bold text-red-400">{metricas.canceladas}</span>
            </div>
            <Ban className="w-5 h-5 text-red-400/60" aria-hidden="true" />
          </div>
        </section>

        {/* Listagem Interativa de OS */}
        {carregando ? (
          <div className="p-12 text-center text-sm text-slate-400">
            Carregando histórico de Ordens de Serviço...
          </div>
        ) : ordensFiltradas.length === 0 ? (
          <div className="p-12 bg-slate-900 border border-slate-800 rounded-2xl text-center space-y-2">
            <p className="text-sm font-medium text-slate-300">
              Nenhuma Ordem de Serviço encontrada com os filtros atuais.
            </p>
            <p className="text-xs text-slate-500">
              Tente ajustar o intervalo de datas, o status selecionado ou limpar a busca.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {ordensFiltradas.map((os) => {
              const emGarantia =
                os.garantia_ate &&
                new Date(os.garantia_ate).getTime() >= Date.now();

              return (
                <button
                  key={os.id}
                  type="button"
                  onClick={() => setOsSelecionada(os)}
                  className="w-full text-left p-4 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-blue-500/40 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition group focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm sm:text-base text-white">
                        OS #{os.numero_os}
                      </span>

                      <span
                        className={`px-2.5 py-0.5 text-[11px] font-medium rounded-full border ${obterBadgeStatus(
                          os.status
                        )}`}
                      >
                        {LABELS_STATUS_OS[os.status]}
                      </span>

                      {os.os_origem_garantia_id && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                          RETORNO GARANTIA
                        </span>
                      )}

                      {emGarantia && (
                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-emerald-500/10 text-emerald-400 flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                          Garantia Ativa
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-medium text-slate-200 truncate">
                      {os.equipamento_tipo} • {os.marca_modelo}
                      {os.numero_serie ? (
                        <span className="text-xs text-slate-400 font-normal">
                          {' '}
                          (Série: {os.numero_serie})
                        </span>
                      ) : null}
                    </p>

                    <p className="text-xs text-slate-400">
                      Cliente: <strong className="text-slate-300">{os.cliente?.nome}</strong> (
                      {formatarCpfCnpj(os.cliente?.cpf_cnpj || '')}) • Aberta em{' '}
                      {new Date(os.criado_em).toLocaleDateString('pt-BR')} às{' '}
                      {new Date(os.criado_em).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/80 shrink-0">
                    <div className="text-left sm:text-right">
                      <span className="text-[11px] text-slate-500 block">Valor Total</span>
                      <span className="text-sm font-bold text-slate-200">
                        R$ {Number(os.valor_total).toFixed(2)}
                      </span>
                    </div>

                    <ChevronRight
                      className="w-5 h-5 text-slate-500 group-hover:text-blue-400 transition"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>

      {/* MODAL UNIVERSAL DE DETALHES DA OS */}
      {osSelecionada && (
        <ModalDetalhesOS
          os={osSelecionada}
          cargoUsuario={cargoUsuario}
          onClose={() => setOsSelecionada(null)}
          onAtualizado={carregarDados}
        />
      )}
    </div>
  );
}
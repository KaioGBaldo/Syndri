'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { LABELS_STATUS_OS, StatusOS } from '@/lib/types';
import { AcaoFluxoOS } from '@/lib/maquina-estados-os';
import {
  actionRegistrarChecklistGarantia,
  actionRevelarSenhaAparelhoBancada,
  actionSalvarLaudoEAvancarBancada,
  actionSolicitarPecaBancada,
} from '@/actions/bancada.actions';
import {
  actionRenovarSignedUrlsFotos,
  actionUploadFotoLaudo,
} from '@/actions/storage.actions';
import { baixarPdfLaudoTecnico, DadosLaudoPdf } from '@/lib/gerarPdfLaudo';
import {
  ArrowLeft,
  Search,
  Wrench,
  ShieldAlert,
  ShieldCheck,
  PackagePlus,
  FileText,
  FileDown,
  UserCheck,
  Plus,
  Trash2,
  X,
  Camera,
  ExternalLink,
  CheckCircle2,
  Clock,
  Send,
  Save,
  FlaskConical,
  KeyRound,
} from 'lucide-react';

interface ItemTabela {
  item: string;
  resultado: string;
}

interface FotoBancada {
  url_base64_ou_storage: string;
  storage_path?: string;
  legenda: string;
}

interface OrdemBancada {
  id: string;
  numero_os: number;
  criado_em: string;
  status: StatusOS;
  equipamento_tipo: string;
  marca_modelo: string;
  numero_serie: string | null;
  defeito_relatado: string;
  checklist_entrada: Record<string, unknown>;
  checklist_garantia: Record<string, unknown>;
  laudo_estruturado: Record<string, unknown>;
  fotos_bancada: FotoBancada[];
  os_origem_garantia_id: string | null;
  empresa: {
    nome_fantasia: string;
    cnpj: string;
    telefone_whatsapp?: string | null;
  };
  cliente: {
    nome: string;
    cpf_cnpj: string;
    telefone_whatsapp: string;
    cep?: string | null;
  };
  criador?: {
    nome: string;
    cargo: string;
  } | null;
  tecnico?: {
    nome: string;
  } | null;
}

type AcaoBancadaPermitida = Extract<
  AcaoFluxoOS,
  | 'ENVIAR_PARECER_ORCAMENTO'
  | 'SALVAR_RASCUNHO_TECNICO'
  | 'ENVIAR_TESTES_FINAIS'
  | 'CONCLUIR_REPARO_EMITIR_LAUDO'
>;

const COLUNAS_BANCADA = `
  id,
  numero_os,
  criado_em,
  status,
  equipamento_tipo,
  marca_modelo,
  numero_serie,
  defeito_relatado,
  checklist_entrada,
  checklist_garantia,
  laudo_estruturado,
  fotos_bancada,
  os_origem_garantia_id,
  empresa:empresas(nome_fantasia, cnpj, telefone_whatsapp),
  cliente:clientes(nome, cpf_cnpj, telefone_whatsapp, cep),
  criador:perfis_usuarios!ordens_servico_criado_por_id_fkey(nome, cargo),
  tecnico:perfis_usuarios!ordens_servico_tecnico_inicial_id_fkey(nome)
`;

export default function BancadaPage() {
  const supabase = createClient();

  const [ordensAbertas, setOrdensAbertas] = useState<OrdemBancada[]>([]);
  const [osAtiva, setOsAtiva] = useState<OrdemBancada | null>(null);
  const [buscaAbertas, setBuscaAbertas] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);

  // Senha temporária revelada sob auditoria
  const [senhaRevelada, setSenhaRevelada] = useState<string | null>(null);
  const [revelandoSenha, setRevelandoSenha] = useState(false);

  // Modal de Conferência de Garantia
  const [modalGarantiaAberto, setModalGarantiaAberto] = useState(false);
  const [motivoRetorno, setMotivoRetorno] = useState<
    | 'MESMO_DEFEITO_REINCIDENTE'
    | 'DEFEITO_RELACIONADO_PECA_TROCADA'
    | 'NOVO_DEFEITO_INDEPENDENTE'
    | 'MAU_USO_QUEDA_LIQUIDO'
    | 'VIOLACAO_SELO_GARANTIA'
  >('MESMO_DEFEITO_REINCIDENTE');
  const [seloIntacto, setSeloIntacto] = useState(true);
  const [evidenciaMauUso, setEvidenciaMauUso] = useState(false);
  const [descGarantia, setDescGarantia] = useState('');
  const [coberturaAprovada, setCoberturaAprovada] = useState(true);

  // Modal de Solicitação de Peças com Links
  const [modalPecaAberto, setModalPecaAberto] = useState(false);
  const [nomePeca, setNomePeca] = useState('');
  const [especPeca, setEspecPeca] = useState('');
  const [qtdPeca, setQtdPeca] = useState(1);
  const [urgenciaPeca, setUrgenciaPeca] = useState<'NORMAL' | 'ALTA' | 'CRITICA'>('NORMAL');
  const [linkInput, setLinkInput] = useState('');
  const [linksSugeridos, setLinksSugeridos] = useState<string[]>([]);

  // Campos Técnicos, Parecer Prévio e Laudo ISO 9001
  const [diagnosticoPrevio, setDiagnosticoPrevio] = useState('');
  const [placaMaeRev, setPlacaMaeRev] = useState('');
  const [corEquip, setCorEquip] = useState('');
  const [inspecaoExterna, setInspecaoExterna] = useState('');
  const [inspecaoInternaItens, setInspecaoInternaItens] = useState<ItemTabela[]>([
    { item: 'Placa-mãe - modelo e revisão', resultado: '' },
  ]);
  const [inspecaoInternaDetalhes, setInspecaoInternaDetalhes] = useState('');
  const [diagnosticoItens, setDiagnosticoItens] = useState<ItemTabela[]>([
    { item: 'Tensões de standby e linhas principais', resultado: '' },
  ]);
  const [diagnosticoEtapasTexto, setDiagnosticoEtapasTexto] = useState('');
  const [servicosRealizados, setServicosRealizados] = useState<ItemTabela[]>([]);
  const [observacoesTecnicas, setObservacoesTecnicas] = useState('');
  const [conclusaoTecnica, setConclusaoTecnica] = useState('');
  const [fotosLaudo, setFotosLaudo] = useState<FotoBancada[]>([]);

  async function carregarFilaBancada() {
    setCarregando(true);
    const { data } = await supabase
      .from('ordens_servico')
      .select(COLUNAS_BANCADA)
      .not('status', 'in', '("CONCLUIDO_ENTREGUE","ENTREGUE_EM_GARANTIA","CANCELADA")')
      .order('criado_em', { ascending: true })
      .limit(100);

    if (data) {
      const lista = data as unknown as OrdemBancada[];
      setOrdensAbertas(lista);

      if (osAtiva) {
        const atualizada = lista.find((o) => o.id === osAtiva.id);
        if (atualizada) await selecionarOS(atualizada);
      } else if (lista.length > 0) {
        await selecionarOS(lista[0]);
      }
    }
    setCarregando(false);
  }

  useEffect(() => {
    carregarFilaBancada();
  }, []);

  async function selecionarOS(os: OrdemBancada) {
    setOsAtiva(os);
    setFeedback(null);
    setSenhaRevelada(null);

    const l = (os.laudo_estruturado || {}) as Record<string, unknown>;
    setDiagnosticoPrevio((l.diagnostico_previo_orcamento as string) || '');
    setPlacaMaeRev((l.placa_mae_modelo_rev as string) || '');
    setCorEquip((l.cor_equipamento as string) || '');
    setInspecaoExterna((l.inspecao_externa as string) || '');
    setInspecaoInternaItens(
      Array.isArray(l.inspecao_interna_itens) && l.inspecao_interna_itens.length > 0
        ? (l.inspecao_interna_itens as ItemTabela[])
        : [{ item: 'Placa-mãe - modelo e revisão', resultado: '' }]
    );
    setInspecaoInternaDetalhes((l.inspecao_interna_detalhes as string) || '');
    setDiagnosticoItens(
      Array.isArray(l.diagnostico_itens) && l.diagnostico_itens.length > 0
        ? (l.diagnostico_itens as ItemTabela[])
        : [{ item: 'Tensões de standby e linhas principais', resultado: '' }]
    );
    setDiagnosticoEtapasTexto((l.diagnostico_etapas_texto as string) || '');
    setServicosRealizados(
      Array.isArray(l.servicos_realizados) ? (l.servicos_realizados as ItemTabela[]) : []
    );
    setObservacoesTecnicas((l.observacoes_tecnicas as string) || '');
    setConclusaoTecnica((l.conclusao_tecnica as string) || '');

    const fotosSalvas = Array.isArray(os.fotos_bancada) ? os.fotos_bancada : [];
    setFotosLaudo(fotosSalvas);

    // Renova Signed URLs expiradas (Storage privado) automaticamente
    const pathsParaRenovar = fotosSalvas
      .map((f) => f.storage_path)
      .filter((p): p is string => Boolean(p));

    if (pathsParaRenovar.length > 0) {
      const resUrls = await actionRenovarSignedUrlsFotos(pathsParaRenovar);
      if (resUrls.ok && resUrls.urls) {
        const fotosRenovadas = fotosSalvas.map((f) =>
          f.storage_path && resUrls.urls?.[f.storage_path]
            ? { ...f, url_base64_ou_storage: resUrls.urls[f.storage_path] }
            : f
        );
        setFotosLaudo(fotosRenovadas);
      }
    }
  }

  const ordensFiltradas = useMemo(() => {
    const termo = buscaAbertas.toLowerCase().trim();
    if (!termo) return ordensAbertas;

    return ordensAbertas.filter(
      (os) =>
        String(os.numero_os).includes(termo.replace('#', '')) ||
        os.cliente?.nome?.toLowerCase().includes(termo) ||
        os.equipamento_tipo.toLowerCase().includes(termo) ||
        os.marca_modelo.toLowerCase().includes(termo) ||
        os.numero_serie?.toLowerCase().includes(termo)
    );
  }, [ordensAbertas, buscaAbertas]);

  async function handleRevelarSenha() {
    if (!osAtiva) return;
    if (senhaRevelada) {
      setSenhaRevelada(null);
      return;
    }

    setRevelandoSenha(true);
    setFeedback(null);

    const res = await actionRevelarSenhaAparelhoBancada(osAtiva.id);
    setRevelandoSenha(false);

    if (!res.ok) {
      setFeedback({ tipo: 'erro', texto: res.error || 'Erro ao revelar senha do aparelho.' });
      return;
    }

    setSenhaRevelada(res.senha || null);
  }

  async function handleSalvarGarantia(e: React.FormEvent) {
    e.preventDefault();
    if (!osAtiva) return;

    setSalvando(true);
    setFeedback(null);

    const res = await actionRegistrarChecklistGarantia(osAtiva.id, {
      motivo_retorno: motivoRetorno,
      selo_integridade_intacto: seloIntacto,
      evidencia_mau_uso: evidenciaMauUso,
      descricao_analise_garantia: descGarantia,
      cobertura_aprovada: coberturaAprovada,
    });

    setSalvando(false);
    if (!res.ok) {
      setFeedback({ tipo: 'erro', texto: res.error || 'Erro ao salvar conferência.' });
      return;
    }

    setModalGarantiaAberto(false);
    setFeedback({ tipo: 'ok', texto: 'Conferência de garantia registrada e auditada!' });
    await carregarFilaBancada();
  }

  function adicionarLinkPeca() {
    const limpo = linkInput.trim();
    if (!limpo) return;
    if (!limpo.startsWith('http://') && !limpo.startsWith('https://')) {
      setFeedback({ tipo: 'erro', texto: 'O link deve começar com http:// ou https://' });
      return;
    }
    if (linksSugeridos.length >= 5) return;
    setLinksSugeridos([...linksSugeridos, limpo]);
    setLinkInput('');
  }

  async function handleEnviarSolicitacaoPeca(e: React.FormEvent) {
    e.preventDefault();
    if (!osAtiva) return;

    setSalvando(true);
    setFeedback(null);

    const res = await actionSolicitarPecaBancada({
      os_id: osAtiva.id,
      nome_peca: nomePeca,
      especificacao_tecnica: especPeca,
      quantidade: qtdPeca,
      urgencia: urgenciaPeca,
      links_sugestao: linksSugeridos,
    });

    setSalvando(false);
    if (!res.ok) {
      setFeedback({ tipo: 'erro', texto: res.error || 'Erro ao solicitar peça.' });
      return;
    }

    setModalPecaAberto(false);
    setNomePeca('');
    setEspecPeca('');
    setQtdPeca(1);
    setLinksSugeridos([]);
    setFeedback({
      tipo: 'ok',
      texto: 'Solicitação de peça enviada ao setor de Compras! Status atualizado automaticamente.',
    });
    await carregarFilaBancada();
  }

  async function handleUploadFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !osAtiva || fotosLaudo.length >= 4) return;

    setSalvando(true);
    setFeedback(null);

    const formData = new FormData();
    formData.append('arquivo', file);
    formData.append('os_id', osAtiva.id);

    const res = await actionUploadFotoLaudo(formData);
    setSalvando(false);
    e.target.value = '';

    if (!res.ok || !res.signedUrl) {
      setFeedback({ tipo: 'erro', texto: res.error || 'Falha ao enviar foto.' });
      return;
    }

    setFotosLaudo([
      ...fotosLaudo,
      {
        url_base64_ou_storage: res.signedUrl,
        storage_path: res.storagePath,
        legenda: `Registro técnico #${fotosLaudo.length + 1}`,
      },
    ]);
  }

  async function executarAcaoBancada(acao: AcaoBancadaPermitida) {
    if (!osAtiva) return;

    setSalvando(true);
    setFeedback(null);

    const res = await actionSalvarLaudoEAvancarBancada({
      os_id: osAtiva.id,
      acao_bancada: acao,
      diagnostico_previo_orcamento: diagnosticoPrevio,
      placa_mae_modelo_rev: placaMaeRev,
      cor_equipamento: corEquip,
      inspecao_externa: inspecaoExterna,
      inspecao_interna_itens: inspecaoInternaItens.filter(
        (i) => i.item.trim() && i.resultado.trim()
      ),
      inspecao_interna_detalhes: inspecaoInternaDetalhes,
      diagnostico_itens: diagnosticoItens.filter((i) => i.item.trim() && i.resultado.trim()),
      diagnostico_etapas_texto: diagnosticoEtapasTexto,
      servicos_realizados: servicosRealizados.filter((i) => i.item.trim() && i.resultado.trim()),
      observacoes_tecnicas: observacoesTecnicas,
      conclusao_tecnica: conclusaoTecnica,
      fotos: fotosLaudo,
    });

    setSalvando(false);
    if (!res.ok) {
      setFeedback({ tipo: 'erro', texto: res.error || 'Erro ao executar ação técnica.' });
      return;
    }

    const mensagens: Record<AcaoBancadaPermitida, string> = {
      ENVIAR_PARECER_ORCAMENTO:
        'Parecer enviado! OS movida automaticamente para Comercial • Aguardando Aprovação.',
      SALVAR_RASCUNHO_TECNICO: 'Anotações e rascunho técnico salvos com sucesso.',
      ENVIAR_TESTES_FINAIS:
        'Laudo registrado! OS avançou automaticamente para Bancada • Testes Finais.',
      CONCLUIR_REPARO_EMITIR_LAUDO:
        'Reparo finalizado e Laudo ISO 9001 emitido! OS liberada para retirada na Recepção.',
    };

    setFeedback({ tipo: 'ok', texto: mensagens[acao] });
    await carregarFilaBancada();
  }

  const garantiaJaConferida =
    osAtiva?.checklist_garantia && Object.keys(osAtiva.checklist_garantia).length > 0;

  const laudoFinalEmitido = Boolean(osAtiva?.laudo_estruturado?.laudo_finalizado);

  // Regras visuais sincronizadas com a Máquina de Estados do servidor
  const emAnaliseInicial =
    osAtiva?.status === 'RECEPCAO_TRIAGEM' || osAtiva?.status === 'BANCADA_ANALISE';
  const emExecucaoReparo = osAtiva?.status === 'BANCADA_EM_REPARO';
  const emTestesFinais = osAtiva?.status === 'BANCADA_TESTES_FINAIS';
  const podeSolicitarPeca = emAnaliseInicial || emExecucaoReparo;
  const aguardandoOutroSetor =
    osAtiva?.status === 'ORCAMENTO_AGUARDANDO_CLIENTE' ||
    osAtiva?.status === 'COMPRAS_AGUARDANDO_PECA' ||
    osAtiva?.status === 'PRONTO_AGUARDANDO_RETIRADA' ||
    osAtiva?.status === 'DEVOLUCAO_SEM_REPARO';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              aria-label="Voltar ao painel principal"
              className="p-2 hover:bg-slate-800 rounded-lg transition focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="font-bold text-base sm:text-lg">Bancada Técnica & Laudos ISO 9001</h1>
              <p className="text-xs text-slate-400">
                Fluxo automático por etapa: diagnóstico prévio, execução e laudo pericial na entrega
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* COLUNA ESQUERDA: FILA DE OS EM ABERTO COM BARRA DE PESQUISA */}
        <aside className="lg:col-span-4 space-y-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-3"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Pesquisar ordens de serviço em aberto"
              value={buscaAbertas}
              onChange={(e) => setBuscaAbertas(e.target.value)}
              placeholder="Buscar OS em aberto (Nº, cliente, modelo)..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs sm:text-sm outline-none focus:border-blue-500"
            />
          </div>

          <div className="text-xs text-slate-400 flex justify-between px-1">
            <span>Fila Ativa ({ordensFiltradas.length} em aberto)</span>
            <span>Ordem cronológica</span>
          </div>

          {carregando ? (
            <p className="text-xs text-slate-400 p-4">Carregando fila técnica...</p>
          ) : ordensFiltradas.length === 0 ? (
            <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl text-center text-xs text-slate-400">
              Nenhuma Ordem de Serviço em aberto encontrada.
            </div>
          ) : (
            <div className="space-y-2 max-h-[75vh] overflow-y-auto pr-1">
              {ordensFiltradas.map((os) => {
                const selecionada = osAtiva?.id === os.id;
                return (
                  <button
                    key={os.id}
                    type="button"
                    onClick={() => selecionarOS(os)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition space-y-1.5 ${
                      selecionada
                        ? 'bg-blue-600/15 border-blue-500 shadow-lg'
                        : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-white">OS #{os.numero_os}</span>
                      {os.os_origem_garantia_id && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                          GARANTIA
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-slate-200 truncate">
                      {os.equipamento_tipo} • {os.marca_modelo}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      Cliente: {os.cliente?.nome}
                    </p>
                    <div className="pt-1 flex items-center justify-between">
                      <span className="px-2 py-0.5 text-[10px] rounded-full bg-slate-950 text-blue-400 border border-slate-800">
                        {LABELS_STATUS_OS[os.status]}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {new Date(os.criado_em).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* COLUNA DIREITA: ESTAÇÃO DE TRABALHO E EDITOR DE LAUDO ISO 9001 */}
        <section className="lg:col-span-8">
          {!osAtiva ? (
            <div className="p-12 bg-slate-900 border border-slate-800 rounded-2xl text-center text-sm text-slate-400">
              Selecione uma Ordem de Serviço em aberto à esquerda para iniciar a análise.
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
              {/* Cabeçalho da OS Selecionada */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-bold text-white">
                      OS #{osAtiva.numero_os} — {osAtiva.equipamento_tipo} {osAtiva.marca_modelo}
                    </h2>
                    <span className="px-2.5 py-0.5 text-xs rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                      {LABELS_STATUS_OS[osAtiva.status]}
                    </span>
                  </div>

                  <p className="text-xs text-slate-300">
                    <strong>Defeito relatado:</strong> {osAtiva.defeito_relatado}
                  </p>

                  <div className="pt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1 text-cyan-400 bg-cyan-500/10 px-2.5 py-0.5 rounded-full border border-cyan-500/20">
                      <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      Aberta por:{' '}
                      <strong>{osAtiva.criador?.nome || 'Sistema / Recepção'}</strong> (
                      {osAtiva.criador?.cargo || 'ATENDIMENTO'})
                    </span>
                    <span>Entrada: {new Date(osAtiva.criado_em).toLocaleString('pt-BR')}</span>
                  </div>
                </div>

                {/* Botões de Ação Rápida Contextuais */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={revelandoSenha}
                    onClick={handleRevelarSenha}
                    className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-cyan-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    {revelandoSenha
                      ? 'Auditando...'
                      : senhaRevelada
                        ? `Senha: ${senhaRevelada}`
                        : 'Revelar Senha'}
                  </button>

                  {podeSolicitarPeca && (
                    <button
                      type="button"
                      onClick={() => setModalPecaAberto(true)}
                      className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <PackagePlus className="w-4 h-4" aria-hidden="true" />
                      Solicitar Peça
                    </button>
                  )}

                  {laudoFinalEmitido && (
                    <button
                      type="button"
                      onClick={async () => {
                        await baixarPdfLaudoTecnico({
                          ...(osAtiva as unknown as DadosLaudoPdf),
                          fotos_bancada: fotosLaudo,
                        });
                      }}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <FileDown className="w-4 h-4" aria-hidden="true" />
                      Baixar PDF Laudo
                    </button>
                  )}
                </div>
              </div>

              {feedback && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl text-xs border ${
                    feedback.tipo === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-red-500/10 border-red-500/30 text-red-400'
                  }`}
                >
                  {feedback.texto}
                </div>
              )}

              {/* AVISO DE BLOQUEIO QUANDO A OS ESTÁ SOB RESPONSABILIDADE DE OUTRO SETOR */}
              {aguardandoOutroSetor && (
                <div className="p-4 bg-slate-950 border border-amber-500/40 rounded-2xl flex items-start gap-3 text-xs">
                  <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-amber-300">
                      OS em etapa externa à Bancada ({LABELS_STATUS_OS[osAtiva.status]})
                    </p>
                    <p className="text-slate-300">
                      {osAtiva.status === 'ORCAMENTO_AGUARDANDO_CLIENTE' &&
                        'Aguardando a Recepção/Comercial registrar a aprovação ou recusa do cliente para liberar a execução.'}
                      {osAtiva.status === 'COMPRAS_AGUARDANDO_PECA' &&
                        'Aguardando o setor de Compras confirmar a chegada da peça solicitada para retornar automaticamente à bancada.'}
                      {osAtiva.status === 'PRONTO_AGUARDANDO_RETIRADA' &&
                        'Reparo concluído e Laudo emitido. Aguardando o cliente retirar o equipamento na Recepção.'}
                      {osAtiva.status === 'DEVOLUCAO_SEM_REPARO' &&
                        'Orçamento recusado. Aguardando a Recepção documentar a devolução do equipamento ao cliente.'}
                    </p>
                  </div>
                </div>
              )}

              {/* BANNER ESPECIAL: CHECKLIST DE CONFERÊNCIA DE GARANTIA */}
              {osAtiva.os_origem_garantia_id && (
                <div className="p-4 bg-amber-500/10 border border-amber-500/40 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <span className="font-bold text-amber-400 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                      ATENDIMENTO EM GARANTIA — Conferência Pericial Obrigatória
                    </span>
                    <p className="text-slate-300">
                      {garantiaJaConferida
                        ? `Conferido por ${String(
                            osAtiva.checklist_garantia.conferido_por_nome
                          )} (${String(osAtiva.checklist_garantia.conferido_por_cargo)}) • Cobertura: ${
                            osAtiva.checklist_garantia.cobertura_aprovada
                              ? 'APROVADA'
                              : 'NEGADA (MAU USO/VIOLAÇÃO)'
                          }`
                        : 'Avalie o motivo do retorno, integridade do selo e indícios de mau uso antes de reparar.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setModalGarantiaAberto(true)}
                    className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold shrink-0 transition"
                  >
                    {garantiaJaConferida ? 'Revisar Garantia' : 'Conferir Garantia'}
                  </button>
                </div>
              )}

              {/* EDITOR TÉCNICO */}
              <div className="space-y-5 text-xs">
                {/* BLOCO 1: PARECER PRÉVIO PARA ORÇAMENTO */}
                <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-2.5">
                  <label
                    htmlFor="diagnostico-previo"
                    className="font-bold text-sm text-amber-400 block"
                  >
                    Parecer Prévio / Diagnóstico para Orçamento{' '}
                    {emAnaliseInicial && '*(Obrigatório para enviar orçamento)*'}
                  </label>
                  <p className="text-slate-400 text-[11px]">
                    Descreva o defeito identificado, peças necessárias e estimativa técnica para o
                    setor comercial negociar com o cliente.
                  </p>
                  <textarea
                    id="diagnostico-previo"
                    rows={3}
                    value={diagnosticoPrevio}
                    onChange={(e) => setDiagnosticoPrevio(e.target.value)}
                    placeholder="Ex: Identificado curto na linha +VIN (DrMOS VCC_GT) e metal líquido extravasado. Necessário substituição do CI e limpeza técnica..."
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl focus:border-amber-500 outline-none"
                  />
                </div>

                {/* BLOCO 2: LAUDO TÉCNICO ISO 9001 */}
                <div
                  className={`space-y-4 p-4 rounded-2xl border ${
                    emExecucaoReparo || emTestesFinais
                      ? 'bg-slate-950 border-emerald-500/40'
                      : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-sm text-emerald-400 flex items-center gap-1.5">
                      <FileText className="w-4 h-4" aria-hidden="true" />
                      Laudo Técnico Pericial ISO 9001
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 text-[10px] font-bold rounded-full ${
                        emExecucaoReparo || emTestesFinais
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {emExecucaoReparo || emTestesFinais
                        ? 'OBRIGATÓRIO AO FINALIZAR REPARO'
                        : 'RASCUNHO OPCIONAL NA ANÁLISE'}
                    </span>
                  </div>

                  {/* Identificação Técnica Complementar */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="laudo-placa" className="block text-slate-400 mb-1">
                        Placa-mãe / Modelo e Revisão
                      </label>
                      <input
                        id="laudo-placa"
                        type="text"
                        value={placaMaeRev}
                        onChange={(e) => setPlacaMaeRev(e.target.value)}
                        placeholder="Ex: Quanta ZGN DAOZGNMBEGO REV: G"
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="laudo-cor" className="block text-slate-400 mb-1">
                        Cor do Equipamento
                      </label>
                      <input
                        id="laudo-cor"
                        type="text"
                        value={corEquip}
                        onChange={(e) => setCorEquip(e.target.value)}
                        placeholder="Ex: Prata / Preto Fosco"
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Seção 2: Inspeção Externa */}
                  <div className="space-y-1.5">
                    <label htmlFor="laudo-insp-ext" className="font-bold text-slate-200 block">
                      2. Inspeção Externa
                    </label>
                    <textarea
                      id="laudo-insp-ext"
                      rows={2}
                      value={inspecaoExterna}
                      onChange={(e) => setInspecaoExterna(e.target.value)}
                      placeholder="Estado físico externo, acessórios conferidos, marcas na carcaça..."
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg"
                    />
                  </div>

                  {/* Seção 3: Inspeção Interna */}
                  <div className="space-y-2 pt-2 border-t border-slate-800/80">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-200">
                        3. Inspeção Interna (Itens & Detalhes)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setInspecaoInternaItens([
                            ...inspecaoInternaItens,
                            { item: '', resultado: '' },
                          ])
                        }
                        className="text-blue-400 hover:underline flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar Linha
                      </button>
                    </div>

                    {inspecaoInternaItens.map((linha, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Item verificado"
                          value={linha.item}
                          onChange={(e) => {
                            const c = [...inspecaoInternaItens];
                            c[idx].item = e.target.value;
                            setInspecaoInternaItens(c);
                          }}
                          className="flex-1 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg"
                        />
                        <input
                          type="text"
                          placeholder="Resultado"
                          value={linha.resultado}
                          onChange={(e) => {
                            const c = [...inspecaoInternaItens];
                            c[idx].resultado = e.target.value;
                            setInspecaoInternaItens(c);
                          }}
                          className="flex-1 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setInspecaoInternaItens(
                              inspecaoInternaItens.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-red-400 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}

                    <textarea
                      rows={2}
                      value={inspecaoInternaDetalhes}
                      onChange={(e) => setInspecaoInternaDetalhes(e.target.value)}
                      placeholder="Descrição técnica detalhada da abertura e inspeção interna..."
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg"
                    />
                  </div>

                  {/* Seção 4: Procedimentos de Diagnóstico */}
                  <div className="space-y-2 pt-2 border-t border-slate-800/80">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-200">
                        4. Procedimentos de Diagnóstico & Medições
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDiagnosticoItens([...diagnosticoItens, { item: '', resultado: '' }])
                        }
                        className="text-blue-400 hover:underline flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar Medição
                      </button>
                    </div>

                    {diagnosticoItens.map((linha, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Teste / Linha"
                          value={linha.item}
                          onChange={(e) => {
                            const c = [...diagnosticoItens];
                            c[idx].item = e.target.value;
                            setDiagnosticoItens(c);
                          }}
                          className="flex-1 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg"
                        />
                        <input
                          type="text"
                          placeholder="Resultado"
                          value={linha.resultado}
                          onChange={(e) => {
                            const c = [...diagnosticoItens];
                            c[idx].resultado = e.target.value;
                            setDiagnosticoItens(c);
                          }}
                          className="flex-1 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDiagnosticoItens(diagnosticoItens.filter((_, i) => i !== idx))
                          }
                          className="text-red-400 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}

                    <textarea
                      rows={3}
                      value={diagnosticoEtapasTexto}
                      onChange={(e) => setDiagnosticoEtapasTexto(e.target.value)}
                      placeholder="Etapas numeradas de diagnóstico..."
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg"
                    />
                  </div>

                  {/* Seção 5: Serviços Realizados */}
                  <div className="space-y-2 pt-2 border-t border-slate-800/80">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-200">
                        5. Serviços / Procedimentos Realizados
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setServicosRealizados([
                            ...servicosRealizados,
                            { item: '', resultado: 'Realizado' },
                          ])
                        }
                        className="text-blue-400 hover:underline flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar Procedimento
                      </button>
                    </div>

                    {servicosRealizados.map((linha, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Procedimento realizado"
                          value={linha.item}
                          onChange={(e) => {
                            const c = [...servicosRealizados];
                            c[idx].item = e.target.value;
                            setServicosRealizados(c);
                          }}
                          className="flex-1 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg"
                        />
                        <input
                          type="text"
                          placeholder="Situação"
                          value={linha.resultado}
                          onChange={(e) => {
                            const c = [...servicosRealizados];
                            c[idx].resultado = e.target.value;
                            setServicosRealizados(c);
                          }}
                          className="w-44 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setServicosRealizados(servicosRealizados.filter((_, i) => i !== idx))
                          }
                          className="text-red-400 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Seções 6 e 7: Observações e Conclusão */}
                  <div className="space-y-3 pt-2 border-t border-slate-800/80">
                    <div>
                      <label htmlFor="laudo-obs" className="font-bold text-slate-200 block mb-1">
                        6. Observações Técnicas
                      </label>
                      <textarea
                        id="laudo-obs"
                        rows={2}
                        value={observacoesTecnicas}
                        onChange={(e) => setObservacoesTecnicas(e.target.value)}
                        placeholder="Observações complementares..."
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg"
                      />
                    </div>

                    <div>
                      <label htmlFor="laudo-conc" className="font-bold text-slate-200 block mb-1">
                        7. Conclusão Técnica{' '}
                        {(emExecucaoReparo || emTestesFinais) && (
                          <span className="text-emerald-400">* (Obrigatória para concluir)</span>
                        )}
                      </label>
                      <textarea
                        id="laudo-conc"
                        rows={3}
                        value={conclusaoTecnica}
                        onChange={(e) => setConclusaoTecnica(e.target.value)}
                        placeholder="Parecer técnico conclusivo sobre o reparo finalizado..."
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg focus:border-emerald-500 outline-none"
                      />
                    </div>
                  </div>

                  {/* Seção 8: Registro Fotográfico (Storage Privado com Signed URLs) */}
                  <div className="space-y-2 pt-2 border-t border-slate-800/80">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-200 flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-cyan-400" />
                        8. Registro Fotográfico ({fotosLaudo.length}/4 fotos)
                      </span>
                      {fotosLaudo.length < 4 && (
                        <label className="px-3 py-1 bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer text-cyan-400 font-medium">
                          {salvando ? 'Enviando...' : '+ Anexar Foto'}
                          <input
                            type="file"
                            disabled={salvando}
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleUploadFoto}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>

                    {fotosLaudo.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {fotosLaudo.map((foto, idx) => (
                          <div
                            key={idx}
                            className="p-2 bg-slate-900 border border-slate-800 rounded-xl space-y-2"
                          >
                            <img
                              src={foto.url_base64_ou_storage}
                              alt={foto.legenda}
                              className="w-full h-32 object-cover rounded-lg"
                            />
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={foto.legenda}
                                onChange={(e) => {
                                  const c = [...fotosLaudo];
                                  c[idx].legenda = e.target.value;
                                  setFotosLaudo(c);
                                }}
                                placeholder="Legenda técnica..."
                                className="flex-1 px-2 py-1 bg-slate-950 border border-slate-800 rounded text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setFotosLaudo(fotosLaudo.filter((_, i) => i !== idx))
                                }
                                className="text-red-400 p-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* BOTÕES AUTOMÁTICOS CONFORME O ESTADO ATUAL DA OS */}
                {!aguardandoOutroSetor && (
                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={salvando}
                      onClick={() => executarAcaoBancada('SALVAR_RASCUNHO_TECNICO')}
                      className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition"
                    >
                      <Save className="w-4 h-4 text-slate-300" />
                      Salvar Rascunho
                    </button>

                    {emAnaliseInicial && (
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() => executarAcaoBancada('ENVIAR_PARECER_ORCAMENTO')}
                        className="px-5 py-2.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 rounded-xl font-bold text-xs sm:text-sm text-white flex items-center gap-2 transition"
                      >
                        <Send className="w-4 h-4" />
                        {salvando ? 'Enviando...' : 'Enviar Parecer p/ Orçamento'}
                      </button>
                    )}

                    {emExecucaoReparo && (
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() => executarAcaoBancada('ENVIAR_TESTES_FINAIS')}
                        className="px-4 py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 rounded-xl font-bold text-xs text-white flex items-center gap-1.5 transition"
                      >
                        <FlaskConical className="w-4 h-4" />
                        Enviar p/ Testes Finais
                      </button>
                    )}

                    {(emExecucaoReparo || emTestesFinais) && (
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() => executarAcaoBancada('CONCLUIR_REPARO_EMITIR_LAUDO')}
                        className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-xl font-bold text-xs sm:text-sm text-white flex items-center gap-2 transition"
                      >
                        <Wrench className="w-4 h-4" />
                        {salvando
                          ? 'Finalizando...'
                          : 'Finalizar Reparo e Emitir Laudo ISO 9001'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* MODAL 1: CONFERÊNCIA DE GARANTIA */}
      {modalGarantiaAberto && osAtiva && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-garantia"
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
        >
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3
                id="titulo-modal-garantia"
                className="font-bold text-base text-amber-400 flex items-center gap-2"
              >
                <ShieldCheck className="w-5 h-5" />
                Checklist Pericial de Garantia — OS #{osAtiva.numero_os}
              </h3>
              <button
                type="button"
                onClick={() => setModalGarantiaAberto(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarGarantia} className="space-y-3.5 text-xs">
              <div>
                <label htmlFor="gar-motivo" className="block text-slate-300 font-medium mb-1">
                  Motivo Identificado para o Retorno *
                </label>
                <select
                  id="gar-motivo"
                  value={motivoRetorno}
                  onChange={(e) =>
                    setMotivoRetorno(
                      e.target.value as
                        | 'MESMO_DEFEITO_REINCIDENTE'
                        | 'DEFEITO_RELACIONADO_PECA_TROCADA'
                        | 'NOVO_DEFEITO_INDEPENDENTE'
                        | 'MAU_USO_QUEDA_LIQUIDO'
                        | 'VIOLACAO_SELO_GARANTIA'
                    )
                  }
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl"
                >
                  <option value="MESMO_DEFEITO_REINCIDENTE">
                    Reincidência do mesmo defeito reparado
                  </option>
                  <option value="DEFEITO_RELACIONADO_PECA_TROCADA">
                    Falha na peça substituída anteriormente
                  </option>
                  <option value="NOVO_DEFEITO_INDEPENDENTE">
                    Novo defeito em setor independente
                  </option>
                  <option value="MAU_USO_QUEDA_LIQUIDO">
                    Indício de mau uso / Queda / Líquido
                  </option>
                  <option value="VIOLACAO_SELO_GARANTIA">
                    Violação do selo de garantia / Abertura externa
                  </option>
                </select>
              </div>

              <div className="space-y-2 p-3 bg-slate-950 border border-slate-800 rounded-xl">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seloIntacto}
                    onChange={(e) => setSeloIntacto(e.target.checked)}
                  />
                  <span>Selo / Lacre interno de garantia está intacto</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evidenciaMauUso}
                    onChange={(e) => setEvidenciaMauUso(e.target.checked)}
                  />
                  <span>Há evidência física de queda, impacto ou oxidação recente</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-emerald-400 font-semibold pt-1">
                  <input
                    type="checkbox"
                    checked={coberturaAprovada}
                    onChange={(e) => setCoberturaAprovada(e.target.checked)}
                  />
                  <span>Aprovar cobertura integral em Garantia (sem custo ao cliente)</span>
                </label>
              </div>

              <div>
                <label htmlFor="gar-desc" className="block text-slate-300 font-medium mb-1">
                  Parecer Técnico da Conferência de Garantia *
                </label>
                <textarea
                  id="gar-desc"
                  required
                  minLength={5}
                  rows={3}
                  value={descGarantia}
                  onChange={(e) => setDescGarantia(e.target.value)}
                  placeholder="Detalhe o estado do selo, da peça anterior e a justificativa..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalGarantiaAberto(false)}
                  className="px-4 py-2 bg-slate-800 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-500 rounded-xl font-bold text-white"
                >
                  {salvando ? 'Registrando...' : 'Salvar Conferência Auditada'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: SOLICITAÇÃO DE PEÇAS COM SUGESTÕES DE LINKS */}
      {modalPecaAberto && osAtiva && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-peca"
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3
                id="titulo-modal-peca"
                className="font-bold text-base text-white flex items-center gap-2"
              >
                <PackagePlus className="w-5 h-5 text-amber-400" />
                Solicitar Peça ao Setor de Compras — OS #{osAtiva.numero_os}
              </h3>
              <button
                type="button"
                onClick={() => setModalPecaAberto(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEnviarSolicitacaoPeca} className="space-y-3.5 text-xs">
              <div>
                <label htmlFor="peca-nome" className="block text-slate-300 mb-1">
                  Nome / Código do Componente *
                </label>
                <input
                  id="peca-nome"
                  type="text"
                  required
                  value={nomePeca}
                  onChange={(e) => setNomePeca(e.target.value)}
                  placeholder="Ex: CI DrMOS AOZ5016QI / Tela OLED Original"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="peca-qtd" className="block text-slate-300 mb-1">
                    Quantidade *
                  </label>
                  <input
                    id="peca-qtd"
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={qtdPeca}
                    onChange={(e) => setQtdPeca(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="peca-urgencia" className="block text-slate-300 mb-1">
                    Prioridade
                  </label>
                  <select
                    id="peca-urgencia"
                    value={urgenciaPeca}
                    onChange={(e) =>
                      setUrgenciaPeca(e.target.value as 'NORMAL' | 'ALTA' | 'CRITICA')
                    }
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="ALTA">Alta</option>
                    <option value="CRITICA">Crítica (Cliente aguardando)</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="peca-espec" className="block text-slate-300 mb-1">
                  Especificação Técnica / Encapsulamento / Revisão
                </label>
                <textarea
                  id="peca-espec"
                  rows={2}
                  value={especPeca}
                  onChange={(e) => setEspecPeca(e.target.value)}
                  placeholder="Detalhes técnicos para evitar compra de versão incompatível..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl"
                />
              </div>

              {/* Sugestões de Links de Compra */}
              <div className="space-y-2 p-3 bg-slate-950 border border-slate-800 rounded-xl">
                <label htmlFor="peca-link" className="block text-slate-300 font-medium">
                  Sugestões de Links de Fornecedores ({linksSugeridos.length}/5)
                </label>
                <div className="flex gap-2">
                  <input
                    id="peca-link"
                    type="url"
                    value={linkInput}
                    onChange={(e) => setLinkInput(e.target.value)}
                    placeholder="https://fornecedor.com.br/peca..."
                    className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={adicionarLinkPeca}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 rounded-lg font-semibold"
                  >
                    Adicionar
                  </button>
                </div>

                {linksSugeridos.length > 0 && (
                  <ul className="space-y-1 pt-1">
                    {linksSugeridos.map((url, idx) => (
                      <li
                        key={idx}
                        className="flex items-center justify-between gap-2 px-2.5 py-1 bg-slate-900 rounded text-[11px]"
                      >
                        <span className="truncate text-cyan-400 flex items-center gap-1">
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          {url}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setLinksSugeridos(linksSugeridos.filter((_, i) => i !== idx))
                          }
                          className="text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalPecaAberto(false)}
                  className="px-4 py-2 bg-slate-800 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-500 rounded-xl font-bold text-white flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {salvando ? 'Enviando...' : 'Enviar Solicitação p/ Compras'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
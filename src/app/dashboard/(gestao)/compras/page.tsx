'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { LABELS_STATUS_OS, StatusOS } from '@/lib/types';
import { validarEResolverTransicao } from '@/lib/maquina-estados-os';
import {
  ArrowLeft,
  PackageCheck,
  ExternalLink,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ShoppingCart,
} from 'lucide-react';

interface SolicitacaoPecaItem {
  id: string;
  os_id: string;
  nome_peca: string;
  especificacao_tecnica: string | null;
  quantidade: number;
  urgencia: 'NORMAL' | 'ALTA' | 'CRITICA';
  links_sugestao: string[];
  status: string;
  criado_em: string;
  ordem?: {
    id: string;
    numero_os: number;
    equipamento_tipo: string;
    marca_modelo: string;
    status: StatusOS;
    cliente?: {
      nome: string;
    } | null;
  } | null;
  solicitante?: {
    nome: string;
  } | null;
}

export default function ComprasPage() {
  const supabase = createClient();

  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoPecaItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [processandoId, setProcessandoId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);

  async function carregarSolicitacoes() {
    setCarregando(true);
    const { data } = await supabase
      .from('solicitacoes_pecas')
      .select(
        `
        id,
        os_id,
        nome_peca,
        especificacao_tecnica,
        quantidade,
        urgencia,
        links_sugestao,
        status,
        criado_em,
        ordem:ordens_servico(
          id,
          numero_os,
          equipamento_tipo,
          marca_modelo,
          status,
          cliente:clientes(nome)
        ),
        solicitante:perfis_usuarios!solicitacoes_pecas_solicitante_id_fkey(nome)
      `
      )
      .order('criado_em', { ascending: false })
      .limit(100);

    if (data) {
      setSolicitacoes(data as unknown as SolicitacaoPecaItem[]);
    }
    setCarregando(false);
  }

  useEffect(() => {
    carregarSolicitacoes();
  }, []);

  async function handleMarcarComprada(item: SolicitacaoPecaItem) {
    setProcessandoId(item.id);
    setFeedback(null);

    const { error } = await supabase
      .from('solicitacoes_pecas')
      .update({ status: 'COMPRADA_EM_TRANSITO' })
      .eq('id', item.id);

    setProcessandoId(null);

    if (error) {
      setFeedback({ tipo: 'erro', texto: 'Erro ao atualizar status da compra.' });
      return;
    }

    setFeedback({
      tipo: 'ok',
      texto: `Compra da peça "${item.nome_peca}" registrada! Aguardando entrega física.`,
    });
    await carregarSolicitacoes();
  }

  async function handleConfirmarChegadaELiberarBancada(item: SolicitacaoPecaItem) {
    setProcessandoId(item.id);
    setFeedback(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setProcessandoId(null);
      setFeedback({ tipo: 'erro', texto: 'Sessão expirada.' });
      return;
    }

    const { data: perfil } = await supabase
      .from('perfis_usuarios')
      .select('id, empresa_id, cargo, ativo')
      .eq('id', user.id)
      .single();

    if (!perfil || !perfil.ativo) {
      setProcessandoId(null);
      setFeedback({ tipo: 'erro', texto: 'Perfil sem permissão.' });
      return;
    }

    // 1. Marca a solicitação atual como ENTREGUE_BANCADA
    const { error: errPeca } = await supabase
      .from('solicitacoes_pecas')
      .update({ status: 'ENTREGUE_BANCADA' })
      .eq('id', item.id);

    if (errPeca) {
      setProcessandoId(null);
      setFeedback({ tipo: 'erro', texto: 'Erro ao registrar recebimento da peça.' });
      return;
    }

    // 2. Verifica se ainda restam outras peças pendentes para a mesma OS
    const { count: pendentesRestantes } = await supabase
      .from('solicitacoes_pecas')
      .select('id', { count: 'exact', head: true })
      .eq('os_id', item.os_id)
      .neq('status', 'ENTREGUE_BANCADA')
      .neq('status', 'CANCELADA');

    if ((pendentesRestantes ?? 0) === 0 && item.ordem?.status === 'COMPRAS_AGUARDANDO_PECA') {
      const transicao = validarEResolverTransicao({
        acao: 'CONFIRMAR_PECA_RECEBIDA',
        cargoUsuario: perfil.cargo,
        estadoAtual: item.ordem.status,
      });

      if (!transicao.ok) {
        setProcessandoId(null);
        setFeedback({ tipo: 'erro', texto: transicao.error });
        return;
      }

      const { error: errOS } = await supabase
        .from('ordens_servico')
        .update({ status: transicao.novoStatus })
        .eq('id', item.os_id)
        .eq('empresa_id', perfil.empresa_id);

      if (errOS) {
        setProcessandoId(null);
        setFeedback({
          tipo: 'erro',
          texto: `Peça baixada, mas erro ao liberar OS para bancada: ${errOS.message}`,
        });
        return;
      }

      await supabase.from('audit_logs').insert({
        empresa_id: perfil.empresa_id,
        usuario_id: perfil.id,
        tabela: 'ordens_servico',
        registro_id: item.os_id,
        acao: 'PECA_RECEBIDA_LIBERADA_BANCADA',
        dados_anteriores: { status: item.ordem.status },
        dados_novos: {
          numero_os: item.ordem.numero_os,
          novo_status: transicao.novoStatus,
          peca_entregue: item.nome_peca,
        },
      });

      setFeedback({
        tipo: 'ok',
        texto: `Peça entregue! OS #${item.ordem.numero_os} retornou automaticamente para Bancada • Em Reparo.`,
      });
    } else {
      setFeedback({
        tipo: 'ok',
        texto: `Peça "${item.nome_peca}" entregue! A OS aguarda as demais peças pendentes.`,
      });
    }

    setProcessandoId(null);
    await carregarSolicitacoes();
  }

  const pendentes = solicitacoes.filter(
    (s) => s.status !== 'ENTREGUE_BANCADA' && s.status !== 'CANCELADA'
  );
  const concluidas = solicitacoes.filter((s) => s.status === 'ENTREGUE_BANCADA');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link
            href="/dashboard"
            aria-label="Voltar ao painel principal"
            className="p-2 hover:bg-slate-800 rounded-lg transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="font-bold text-base sm:text-lg">Compras & Suprimentos Técnicos</h1>
            <p className="text-xs text-slate-400">
              Cotação de componentes e liberação automática de OS para a bancada
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        {feedback && (
          <div
            role="alert"
            className={`p-3.5 rounded-xl text-xs border ${
              feedback.tipo === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-400'
            }`}
          >
            {feedback.texto}
          </div>
        )}

        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Solicitações Aguardando Compra ou Entrega ({pendentes.length})
          </h2>

          {carregando ? (
            <p className="text-xs text-slate-400">Carregando solicitações...</p>
          ) : pendentes.length === 0 ? (
            <div className="p-8 bg-slate-900 border border-slate-800 rounded-2xl text-center text-xs text-slate-400">
              Nenhuma peça pendente de compra ou entrega no momento.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pendentes.map((item) => (
                <div
                  key={item.id}
                  className="p-4 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-white">
                        OS #{item.ordem?.numero_os} • {item.nome_peca} (x{item.quantidade})
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                          item.urgencia === 'CRITICA'
                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                            : item.urgencia === 'ALTA'
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                              : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {item.urgencia}
                      </span>
                    </div>

                    <p className="text-slate-300">
                      Equipamento: {item.ordem?.equipamento_tipo} {item.ordem?.marca_modelo} •
                      Cliente: {item.ordem?.cliente?.nome}
                    </p>

                    {item.ordem?.status && (
                      <p className="text-[11px] text-blue-400">
                        Status atual da OS: {LABELS_STATUS_OS[item.ordem.status]}
                      </p>
                    )}

                    {item.especificacao_tecnica && (
                      <p className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-300">
                        <strong>Especificação:</strong> {item.especificacao_tecnica}
                      </p>
                    )}

                    {Array.isArray(item.links_sugestao) && item.links_sugestao.length > 0 && (
                      <div className="space-y-1 pt-1">
                        <span className="text-[11px] text-slate-400 block">
                          Links sugeridos pelo técnico:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {item.links_sugestao.map((url, idx) => (
                            <a
                              key={idx}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-[11px] text-cyan-400 flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Fornecedor #{idx + 1}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] text-slate-500">
                      Solicitado por {item.solicitante?.nome || 'Técnico'} em{' '}
                      {new Date(item.criado_em).toLocaleString('pt-BR')}
                    </p>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-800">
                    {item.status === 'PENDENTE_COTACAO' && (
                      <button
                        type="button"
                        disabled={processandoId === item.id}
                        onClick={() => handleMarcarComprada(item)}
                        className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 transition"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        Marcar como Comprada
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={processandoId === item.id}
                      onClick={() => handleConfirmarChegadaELiberarBancada(item)}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 transition"
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                      {processandoId === item.id
                        ? 'Liberando...'
                        : 'Confirmar Chegada e Liberar Bancada'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Histórico de Peças Já Entregues à Bancada */}
        {concluidas.length > 0 && (
          <section className="space-y-3 pt-4 border-t border-slate-800">
            <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              Entregues à Bancada ({concluidas.length})
            </h2>
            <div className="space-y-2">
              {concluidas.slice(0, 15).map((item) => (
                <div
                  key={item.id}
                  className="p-3 bg-slate-900/60 border border-slate-800 rounded-xl flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-200">
                      OS #{item.ordem?.numero_os} — {item.nome_peca} (x{item.quantidade})
                    </span>
                    <span className="text-slate-400 block text-[11px]">
                      {item.ordem?.equipamento_tipo} {item.ordem?.marca_modelo}
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[11px]">
                    Entregue à Bancada
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
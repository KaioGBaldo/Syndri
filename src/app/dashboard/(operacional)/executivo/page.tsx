'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { LABELS_STATUS_OS, StatusOS } from '@/lib/types';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  ArrowLeft,
  TrendingUp,
  DollarSign,
  ShieldCheck,
  AlertTriangle,
  Percent,
} from 'lucide-react';

export default function ExecutivoPage() {
  const supabase = createClient();

  const [carregando, setCarregando] = useState(true);
  const [faturamentoTotal, setFaturamentoTotal] = useState(0);
  const [custoPecasTotal, setCustoPecasTotal] = useState(0);
  const [despesasCaixa, setDespesasCaixa] = useState(0);
  const [dadosGraficoStatus, setDadosGraficoStatus] = useState<{ etapa: string; quantidade: number }[]>([]);
  const [osParadas, setOsParadas] = useState<{ numero_os: number; marca_modelo: string; dias: number }[]>([]);
  const [garantiasVencendo, setGarantiasVencendo] = useState<{ numero_os: number; marca_modelo: string; garantia_ate: string }[]>([]);

  useEffect(() => {
    async function carregarIndicadores() {
      setCarregando(true);

      // 1. Busca todas as OS da empresa
      const { data: ordens } = await supabase
        .from('ordens_servico')
        .select('numero_os, marca_modelo, status, valor_total, ultima_movimentacao_em, garantia_ate');

      // 2. Busca custo real das peças compradas
      const { data: pecas } = await supabase
        .from('solicitacoes_pecas')
        .select('custo_real_peca');

      // 3. Busca saídas financeiras
      const { data: movs } = await supabase
        .from('caixa_movimentacoes')
        .select('tipo, valor');

      if (ordens) {
        // Faturamento de OS não canceladas
        const fat = ordens
          .filter((o) => o.status !== 'CANCELADA')
          .reduce((acc, o) => acc + Number(o.valor_total || 0), 0);
        setFaturamentoTotal(fat);

        // Agrupamento para o Gráfico de Barras por Etapa
        const contagem: Record<string, number> = {};
        ordens.forEach((o) => {
          const labelCurta = LABELS_STATUS_OS[o.status as StatusOS]?.split(':')[0] || o.status;
          contagem[labelCurta] = (contagem[labelCurta] || 0) + 1;
        });
        setDadosGraficoStatus(
          Object.entries(contagem).map(([etapa, quantidade]) => ({ etapa, quantidade }))
        );

        // OS paradas há mais de 7 dias
        const agora = Date.now();
        const seteDiasMs = 7 * 24 * 60 * 60 * 1000;
        const paradas = ordens
          .filter(
            (o) =>
              o.status !== 'ENTREGUE_EM_GARANTIA' &&
              o.status !== 'CANCELADA' &&
              agora - new Date(o.ultima_movimentacao_em).getTime() > seteDiasMs
          )
          .map((o) => ({
            numero_os: o.numero_os,
            marca_modelo: o.marca_modelo,
            dias: Math.floor((agora - new Date(o.ultima_movimentacao_em).getTime()) / (24 * 60 * 60 * 1000)),
          }));
        setOsParadas(paradas);

        // Garantias ativas ou vencendo em até 15 dias
        const quinzeDiasMs = 15 * 24 * 60 * 60 * 1000;
        const garantias = ordens
          .filter((o) => {
            if (!o.garantia_ate) return false;
            const venc = new Date(o.garantia_ate).getTime();
            return venc >= agora && venc - agora <= quinzeDiasMs;
          })
          .map((o) => ({
            numero_os: o.numero_os,
            marca_modelo: o.marca_modelo,
            garantia_ate: o.garantia_ate!,
          }));
        setGarantiasVencendo(garantias);
      }

      if (pecas) {
        const custo = pecas.reduce((acc, p) => acc + Number(p.custo_real_peca || 0), 0);
        setCustoPecasTotal(custo);
      }

      if (movs) {
        const saidas = movs
          .filter((m) => m.tipo === 'SAIDA' || m.tipo === 'AJUSTE_INTERNO_NAO_FISCAL')
          .reduce((acc, m) => acc + Number(m.valor || 0), 0);
        setDespesasCaixa(saidas);
      }

      setCarregando(false);
    }

    carregarIndicadores();
  }, []);

  const lucroOperacional = faturamentoTotal - custoPecasTotal - despesasCaixa;
  const markupMedio = custoPecasTotal > 0 ? ((faturamentoTotal / custoPecasTotal - 1) * 100).toFixed(1) : '100.0';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-slate-800 rounded-lg transition">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="font-bold text-base sm:text-lg">Dashboards Executivos</h1>
            <p className="text-xs text-slate-400">Visão Estratégica: Faturamento, Markup, Gargalos e Garantias</p>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        {carregando ? (
          <p className="text-sm text-slate-400">Calculando indicadores...</p>
        ) : (
          <>
            {/* Cards Principais */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
                <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
                  <span>Faturamento Bruto (OS)</span>
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                </div>
                <p className="text-2xl font-bold text-white">R$ {faturamentoTotal.toFixed(2)}</p>
              </div>

              <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
                <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
                  <span>Custo Peças + Saídas</span>
                  <TrendingUp className="w-4 h-4 text-red-400" />
                </div>
                <p className="text-2xl font-bold text-red-400">
                  R$ {(custoPecasTotal + despesasCaixa).toFixed(2)}
                </p>
              </div>

              <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
                <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
                  <span>Resultado Líquido</span>
                  <ShieldCheck className="w-4 h-4 text-blue-400" />
                </div>
                <p className={`text-2xl font-bold ${lucroOperacional >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  R$ {lucroOperacional.toFixed(2)}
                </p>
              </div>

              <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
                <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
                  <span>Markup s/ Peças</span>
                  <Percent className="w-4 h-4 text-purple-400" />
                </div>
                <p className="text-2xl font-bold text-purple-400">{markupMedio}%</p>
              </div>
            </div>

            {/* Gráfico de Fluxo por Etapa */}
            <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
              <h2 className="font-bold text-sm mb-4">Distribuição de Ordens de Serviço por Etapa</h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dadosGraficoStatus}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="etapa" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', fontSize: '12px' }}
                    />
                    <Bar dataKey="quantidade" name="Qtd. OS" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Alertas Críticos (OS Paradas + Garantias Vencendo) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
                <div className="flex items-center gap-2 text-amber-400">
                  <AlertTriangle className="w-5 h-5" />
                  <h3 className="font-bold text-sm">Equipamentos Parados (+7 dias sem mexer)</h3>
                </div>
                {osParadas.length === 0 ? (
                  <p className="text-xs text-slate-400">Nenhum equipamento estagnado na bancada.</p>
                ) : (
                  osParadas.map((p) => (
                    <div key={p.numero_os} className="p-3 bg-slate-950 border border-red-500/20 rounded-xl text-xs flex justify-between">
                      <span>OS #{p.numero_os} — {p.marca_modelo}</span>
                      <span className="text-red-400 font-bold">{p.dias} dias parada</span>
                    </div>
                  ))
                )}
              </div>

              <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
                <div className="flex items-center gap-2 text-emerald-400">
                  <ShieldCheck className="w-5 h-5" />
                  <h3 className="font-bold text-sm">Garantias Próximas do Vencimento (Pós-Venda)</h3>
                </div>
                {garantiasVencendo.length === 0 ? (
                  <p className="text-xs text-slate-400">Nenhuma garantia vencendo nos próximos 15 dias.</p>
                ) : (
                  garantiasVencendo.map((g) => (
                    <div key={g.numero_os} className="p-3 bg-slate-950 border border-emerald-500/20 rounded-xl text-xs flex justify-between">
                      <span>OS #{g.numero_os} — {g.marca_modelo}</span>
                      <span className="text-emerald-400">
                        Vence: {new Date(g.garantia_ate).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
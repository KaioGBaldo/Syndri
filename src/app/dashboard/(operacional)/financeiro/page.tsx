'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { CargoUsuario } from '@/lib/types';
import { ArrowLeft, DollarSign, Check, X, FileCheck2 } from 'lucide-react';

interface Movimentacao {
  id: string;
  tipo: string;
  valor: number;
  descricao: string;
  nf_emitida: boolean;
  numero_nf: string | null;
  criado_em: string;
}

interface Reembolso {
  id: string;
  valor: number;
  motivo: string;
  status: string;
  criado_em: string;
  ordens_servico: { numero_os: number } | null;
}

export default function FinanceiroPage() {
  const supabase = createClient();

  const [usuarioId, setUsuarioId] = useState('');
  const [empresaId, setEmpresaId] = useState('');
  const [cargo, setCargo] = useState<CargoUsuario>('CAIXA');

  const [movimentacoes, setMovimentacoes] = useState<Movimentacao[]>([]);
  const [reembolsos, setReembolsos] = useState<Reembolso[]>([]);

  // Formulário de lançamento
  const [tipo, setTipo] = useState('ENTRADA');
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [nfEmitida, setNfEmitida] = useState(false);
  const [numeroNf, setNumeroNf] = useState('');

  async function carregarTudo() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setUsuarioId(user.id);

    const { data: perfil } = await supabase
      .from('perfis_usuarios')
      .select('empresa_id, cargo')
      .eq('id', user.id)
      .single();

    if (perfil) {
      setEmpresaId(perfil.empresa_id);
      setCargo(perfil.cargo as CargoUsuario);
    }

    const { data: movs } = await supabase
      .from('caixa_movimentacoes')
      .select('*')
      .order('criado_em', { ascending: false });

    if (movs) setMovimentacoes(movs);

    const { data: reemb } = await supabase
      .from('reembolsos')
      .select('*, ordens_servico(numero_os)')
      .order('criado_em', { ascending: false });

    if (reemb) setReembolsos(reemb as unknown as Reembolso[]);
  }

  useEffect(() => {
    carregarTudo();
  }, []);

  async function handleLancarCaixa(e: React.FormEvent) {
    e.preventDefault();
    if (!valor || !descricao) return;

    const { error } = await supabase.from('caixa_movimentacoes').insert({
      empresa_id: empresaId,
      usuario_id: usuarioId,
      tipo,
      valor: parseFloat(valor),
      descricao,
      nf_emitida: nfEmitida,
      numero_nf: nfEmitida ? numeroNf : null,
    });

    if (error) {
      alert('Erro ao lançar: ' + error.message);
      return;
    }

    setValor('');
    setDescricao('');
    setNfEmitida(false);
    setNumeroNf('');
    carregarTudo();
  }

  async function decidirReembolso(id: string, decisao: 'APROVADO' | 'NEGADO') {
    await supabase
      .from('reembolsos')
      .update({
        status: decisao,
        aprovador_id: usuarioId,
      })
      .eq('id', id);

    carregarTudo();
  }

  const podeAprovarReembolso = cargo === 'DONO' || cargo === 'FINANCEIRO';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="p-2 hover:bg-slate-800 rounded-lg transition">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="font-bold text-base sm:text-lg">Caixa e Controle Financeiro</h1>
              <p className="text-xs text-slate-400">Lançamentos, Notas Fiscais e Aprovação de Reembolsos</p>
            </div>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-green-500/10 text-green-400 border border-green-500/20">
            {cargo}
          </span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Novo Lançamento */}
        <section className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 h-fit space-y-4">
          <div className="flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-green-400" />
            <h2 className="font-bold text-base">Novo Lançamento no Caixa</h2>
          </div>

          <form onSubmit={handleLancarCaixa} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Tipo de Movimentação</label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
              >
                <option value="ENTRADA">Entrada (Recebimento OS / Venda)</option>
                <option value="SAIDA">Saída (Despesa / Fornecedor)</option>
                {podeAprovarReembolso && (
                  <option value="AJUSTE_INTERNO_NAO_FISCAL">
                    Despesa Avulsa / Ajuste Interno (Sem Comprovante Fiscal)
                  </option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Valor (R$)</label>
              <input
                type="number"
                step="0.01"
                required
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Descrição</label>
              <input
                type="text"
                required
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex: Pagamento OS #1 via Pix"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={nfEmitida}
                onChange={(e) => setNfEmitida(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-green-500"
              />
              Nota Fiscal (NF-e / NFS-e) emitida
            </label>

            {nfEmitida && (
              <div>
                <label className="block text-xs text-slate-400 mb-1">Número da NF</label>
                <input
                  type="text"
                  value={numeroNf}
                  onChange={(e) => setNumeroNf(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
                />
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 bg-green-600 hover:bg-green-500 rounded-lg font-medium text-sm transition"
            >
              Registrar Movimentação
            </button>
          </form>
        </section>

        {/* Extrato e Reembolsos */}
        <section className="lg:col-span-7 space-y-6">
          {/* Fila de Reembolsos */}
          {reembolsos.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h2 className="font-bold text-sm text-amber-400">Solicitações de Reembolso</h2>
              {reembolsos.map((r) => (
                <div
                  key={r.id}
                  className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-bold">
                      OS #{r.ordens_servico?.numero_os} — R$ {Number(r.valor).toFixed(2)}
                    </span>
                    <p className="text-slate-400">{r.motivo}</p>
                    <span className="text-[11px] font-semibold text-blue-400">Status: {r.status}</span>
                  </div>

                  {podeAprovarReembolso && r.status === 'PENDENTE' && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => decidirReembolso(r.id, 'APROVADO')}
                        className="p-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg"
                        title="Aprovar"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => decidirReembolso(r.id, 'NEGADO')}
                        className="p-2 bg-red-600 hover:bg-red-500 rounded-lg"
                        title="Negar"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Histórico de Caixa */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h2 className="font-bold text-base">Últimas Movimentações</h2>
            {movimentacoes.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhuma movimentação registrada.</p>
            ) : (
              <div className="space-y-2">
                {movimentacoes.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 bg-slate-950 border border-slate-800/80 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-medium text-slate-200">{m.descricao}</p>
                      <div className="flex items-center gap-2 text-slate-400 mt-0.5">
                        <span>{new Date(m.criado_em).toLocaleString('pt-BR')}</span>
                        {m.nf_emitida && (
                          <span className="flex items-center gap-1 text-emerald-400">
                            <FileCheck2 className="w-3 h-3" /> NF {m.numero_nf}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`font-bold text-sm ${
                        m.tipo === 'ENTRADA' ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {m.tipo === 'ENTRADA' ? '+' : '-'} R$ {Number(m.valor).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { CargoUsuario } from '@/lib/types';
import { ArrowLeft, UserPlus, Bell, ShieldAlert, Users } from 'lucide-react';

interface MembroEquipe {
  id: string;
  nome: string;
  cargo: CargoUsuario;
  ativo: boolean;
}

interface Notificacao {
  id: string;
  titulo: string;
  mensagem: string;
  criado_em: string;
}

interface AuditLog {
  id: string;
  tabela: string;
  acao: string;
  criado_em: string;
  dados_novos: { numero_os?: number; status?: string };
}

export default function EquipeAuditoriaPage() {
  const supabase = createClient();

  const [equipe, setEquipe] = useState<MembroEquipe[]>([]);
  const [notificacoes, setNotificacoes] = useState<Notificacao[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);

  // Formulário novo colaborador
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [cargo, setCargo] = useState<CargoUsuario>('TECNICO');
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function carregarDados() {
    const { data: membros } = await supabase
      .from('perfis_usuarios')
      .select('id, nome, cargo, ativo')
      .order('nome');
    if (membros) setEquipe(membros as MembroEquipe[]);

    const { data: notifs } = await supabase
      .from('notificacoes_internas')
      .select('id, titulo, mensagem, criado_em')
      .order('criado_em', { ascending: false })
      .limit(10);
    if (notifs) setNotificacoes(notifs);

    const { data: auditoria } = await supabase
      .from('audit_logs')
      .select('id, tabela, acao, criado_em, dados_novos')
      .order('criado_em', { ascending: false })
      .limit(15);
    if (auditoria) setLogs(auditoria as AuditLog[]);
  }

  useEffect(() => {
    carregarDados();
  }, []);

  async function handleCadastrarMembro(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setFeedback('');

    const res = await fetch('/api/equipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, email, senha, cargo }),
    });

    const json = await res.json();
    if (!res.ok) {
      setFeedback('Erro: ' + json.error);
      setSalvando(false);
      return;
    }

    setFeedback(`Colaborador ${nome} (${cargo}) cadastrado com sucesso!`);
    setNome('');
    setEmail('');
    setSenha('');
    setSalvando(false);
    carregarDados();
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link href="/dashboard" className="p-2 hover:bg-slate-800 rounded-lg transition">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="font-bold text-base sm:text-lg">Equipe, Alertas e Auditoria ISO 27001</h1>
            <p className="text-xs text-slate-400">Controle de Acessos (RBAC), Notificações e Logs Imutáveis</p>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cadastrar Funcionário */}
        <section className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 h-fit space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-rose-400" />
            <h2 className="font-bold text-base">Cadastrar Novo Colaborador</h2>
          </div>

          {feedback && (
            <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-300 text-xs">
              {feedback}
            </div>
          )}

          <form onSubmit={handleCadastrarMembro} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Nome Completo</label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Cargo / Perfil de Acesso</label>
              <select
                value={cargo}
                onChange={(e) => setCargo(e.target.value as CargoUsuario)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
              >
                <option value="TECNICO">Técnico (Bancada)</option>
                <option value="GERENTE">Gerente</option>
                <option value="CAIXA">Caixa / Recepção</option>
                <option value="COMPRAS">Setor de Compras / Peças</option>
                <option value="FINANCEIRO">Financeiro</option>
                <option value="DONO">Sócio / Dono</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">E-mail de Login</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Senha Inicial (mín. 8 caracteres)</label>
              <input
                type="password"
                required
                minLength={8}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={salvando}
              className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 rounded-lg font-medium text-sm transition"
            >
              {salvando ? 'Criando acesso...' : 'Cadastrar na Equipe'}
            </button>
          </form>

          {/* Lista da Equipe */}
          <div className="pt-4 border-t border-slate-800 space-y-2">
            <h3 className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
              <Users className="w-4 h-4" /> Equipe Ativa ({equipe.length})
            </h3>
            {equipe.map((m) => (
              <div key={m.id} className="p-2.5 bg-slate-950 rounded-xl flex justify-between items-center text-xs">
                <span className="font-medium">{m.nome}</span>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[11px]">
                  {m.cargo}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Alertas Internos e Trilha de Auditoria */}
        <section className="lg:col-span-7 space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-amber-400">
              <Bell className="w-5 h-5" />
              <h2 className="font-bold text-base">Alertas Operacionais (Troca de Técnico / Peças)</h2>
            </div>
            {notificacoes.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhuma notificação recente.</p>
            ) : (
              notificacoes.map((n) => (
                <div key={n.id} className="p-3 bg-slate-950 border border-amber-500/20 rounded-xl text-xs">
                  <div className="flex justify-between font-bold text-amber-400 mb-1">
                    <span>{n.titulo}</span>
                    <span className="text-slate-500 font-normal">
                      {new Date(n.criado_em).toLocaleString('pt-BR')}
                    </span>
                  </div>
                  <p className="text-slate-300">{n.mensagem}</p>
                </div>
              ))
            )}
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-blue-400">
              <ShieldAlert className="w-5 h-5" />
              <h2 className="font-bold text-base">Trilha de Auditoria Imutável (ISO 27001)</h2>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {logs.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhum evento registrado ainda.</p>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="p-2.5 bg-slate-950 border border-slate-800/80 rounded-xl text-xs flex justify-between items-center">
                    <div>
                      <span className="font-mono text-blue-400">[{l.acao}]</span>{' '}
                      <span>
                        OS #{l.dados_novos?.numero_os} → Status: <strong>{l.dados_novos?.status}</strong>
                      </span>
                    </div>
                    <span className="text-slate-500 text-[11px]">
                      {new Date(l.criado_em).toLocaleString('pt-BR')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
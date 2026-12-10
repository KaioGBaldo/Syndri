'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { ShieldCheck, Building2 } from 'lucide-react';

export default function CadastroEmpresaPage() {
  const router = useRouter();
  const supabase = createClient();

  const [nomeFantasia, setNomeFantasia] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [telefone, setTelefone] = useState('');
  const [nomeDono, setNomeDono] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [aceiteLgpd, setAceiteLgpd] = useState(false);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  async function handleCadastro(e: React.FormEvent) {
    e.preventDefault();
    setErro('');

    if (!aceiteLgpd) {
      setErro('É obrigatório aceitar os Termos de Uso e Política de Privacidade (LGPD).');
      return;
    }

    setCarregando(true);

    // 1. Cria a conta de acesso no Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password: senha,
    });

    if (authError || !authData.user) {
      setErro(authError?.message || 'Erro ao criar usuário.');
      setCarregando(false);
      return;
    }

// 2. Cria a Empresa e vincula o Dono via função segura no banco
    const { error: rpcError } = await supabase.rpc('cadastrar_nova_empresa', {
      p_user_id: authData.user.id,
      p_nome_fantasia: nomeFantasia,
      p_cnpj: cnpj,
      p_telefone: telefone,
      p_nome_dono: nomeDono,
    });

    if (rpcError) {
      setErro('Erro ao registrar empresa: ' + rpcError.message);
      setCarregando(false);
      return;
    }

    router.push('/dashboard');
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 bg-blue-600/20 text-blue-400 rounded-xl">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Cadastrar Assistência Técnica</h1>
            <p className="text-sm text-slate-400">Ambiente isolado e seguro (LGPD / ISO 27001)</p>
          </div>
        </div>

        {erro && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {erro}
          </div>
        )}

        <form onSubmit={handleCadastro} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Nome da Assistência</label>
              <input
                type="text"
                required
                value={nomeFantasia}
                onChange={(e) => setNomeFantasia(e.target.value)}
                placeholder="Ex: TechFix Reparos"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm focus:border-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">CNPJ</label>
              <input
                type="text"
                required
                value={cnpj}
                onChange={(e) => setCnpj(e.target.value)}
                placeholder="00.000.000/0001-00"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm focus:border-blue-500 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Seu Nome (Dono)</label>
              <input
                type="text"
                required
                value={nomeDono}
                onChange={(e) => setNomeDono(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm focus:border-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">WhatsApp da Loja</label>
              <input
                type="tel"
                required
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="(00) 90000-0000"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm focus:border-blue-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">E-mail de Acesso</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm focus:border-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Senha Forte (mín. 8 caracteres)</label>
            <input
              type="password"
              required
              minLength={8}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm focus:border-blue-500 outline-none"
            />
          </div>

          <label className="flex items-start gap-2.5 pt-2 cursor-pointer">
            <input
              type="checkbox"
              checked={aceiteLgpd}
              onChange={(e) => setAceiteLgpd(e.target.checked)}
              className="mt-1 rounded border-slate-700 bg-slate-950 text-blue-600"
            />
            <span className="text-xs text-slate-400 leading-relaxed">
              Declaro estar ciente de que a empresa atua como <strong>Controladora</strong> dos dados dos clientes inseridos no sistema, em conformidade com a <strong>LGPD (Lei 13.709/2018)</strong>, e concordo com o armazenamento seguro em nuvem criptografada.
            </span>
          </label>

          <button
            type="submit"
            disabled={carregando}
            className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg font-medium text-sm transition flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            {carregando ? 'Configurando ambiente seguro...' : 'Criar Minha Empresa'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-400">
          Já possui conta?{' '}
          <Link href="/login" className="text-blue-400 hover:underline">
            Fazer login
          </Link>
        </p>
      </div>
    </div>
  );
}
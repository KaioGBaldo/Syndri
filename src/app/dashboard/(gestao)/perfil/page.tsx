'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { CargoUsuario } from '@/lib/types';
import { ConfiguracaoMfa } from '@/components/ConfiguracaoMfa';
import { ArrowLeft, UserCircle, Building2, Mail, BadgeCheck } from 'lucide-react';

interface DadosPerfil {
  nome: string;
  email: string;
  cargo: CargoUsuario;
  empresaNome: string;
}

export default function MeuPerfilPage() {
  const supabase = createClient();
  const [perfil, setPerfil] = useState<DadosPerfil | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    async function carregarPerfil() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return;

      const { data } = await supabase
        .from('perfis_usuarios')
        .select('nome, cargo, empresas(nome_fantasia)')
        .eq('id', user.id)
        .single();

      if (data) {
        setPerfil({
          nome: data.nome,
          email: user.email || '',
          cargo: data.cargo as CargoUsuario,
          empresaNome:
            (data.empresas as unknown as { nome_fantasia: string })?.nome_fantasia || 'Empresa',
        });
      }
      setCarregando(false);
    }

    carregarPerfil();
  }, []);

  const mfaObrigatorio = perfil?.cargo === 'DONO' || perfil?.cargo === 'GERENTE';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link
            href="/dashboard"
            aria-label="Voltar ao painel principal"
            className="p-2 hover:bg-slate-800 rounded-lg transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="font-bold text-base sm:text-lg">Meu Perfil & Segurança</h1>
            <p className="text-xs text-slate-400">
              Informações da conta e autenticação em dois fatores (2FA)
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        {/* Card de Dados do Perfil */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
            <div className="p-3 bg-blue-600/15 text-blue-400 rounded-xl">
              <UserCircle className="w-7 h-7" />
            </div>
            <div>
              <h2 className="font-bold text-base text-white">
                {carregando ? 'Carregando dados...' : perfil?.nome}
              </h2>
              <p className="text-xs text-slate-400">Credencial corporativa ativa</p>
            </div>
          </div>

          {!carregando && perfil && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-blue-400" /> E-mail de Acesso
                </span>
                <p className="font-semibold text-slate-200 break-all">{perfil.email}</p>
              </div>

              <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <BadgeCheck className="w-3.5 h-3.5 text-emerald-400" /> Cargo / Permissão
                </span>
                <p className="font-bold text-emerald-400">{perfil.cargo}</p>
              </div>

              <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-cyan-400" /> Assistência Vinculada
                </span>
                <p className="font-semibold text-slate-200">{perfil.empresaNome}</p>
              </div>
            </div>
          )}
        </section>

        {/* Seção de Segurança & MFA (2FA) */}
        <section>
          <ConfiguracaoMfa obrigatorio={mfaObrigatorio} />
        </section>
      </main>
    </div>
  );
}
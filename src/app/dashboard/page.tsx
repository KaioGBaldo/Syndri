import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { connection } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { CargoUsuario } from '@/lib/types';
import { SegurancaSessao } from '@/components/SegurancaSessao';
import {
  Wrench,
  ClipboardList,
  DollarSign,
  Package,
  BarChart3,
  Users,
  ShieldAlert,
  LogOut,
  UserCircle,
  ShieldCheck,
} from 'lucide-react';

interface ModuloMenu {
  titulo: string;
  descricao: string;
  href: string;
  cargosPermitidos: CargoUsuario[];
  icone: React.ReactNode;
}

const MODULOS: ModuloMenu[] = [
  {
    titulo: 'Entrada e Saída (Recepção)',
    descricao: 'Abertura de OS, aprovação comercial de orçamentos, entregas e garantias',
    href: '/dashboard/recepcao',
    cargosPermitidos: ['DONO', 'GERENTE', 'CAIXA', 'ATENDENTE'],
    icone: <ClipboardList className="w-6 h-6 text-emerald-400" />,
  },
  {
    titulo: 'Bancada Técnica',
    descricao: 'Análise técnica, parecer de orçamento, execução de reparos e laudos ISO 9001',
    href: '/dashboard/bancada',
    cargosPermitidos: ['DONO', 'GERENTE', 'TECNICO'],
    icone: <Wrench className="w-6 h-6 text-blue-400" />,
  },
  {
    titulo: 'Compras e Peças',
    descricao: 'Solicitações dos técnicos, cotação de componentes e liberação para bancada',
    href: '/dashboard/compras',
    cargosPermitidos: ['DONO', 'GERENTE', 'COMPRAS'],
    icone: <Package className="w-6 h-6 text-amber-400" />,
  },
  {
    titulo: 'Caixa e Financeiro',
    descricao: 'Movimentações, emissão de NF e aprovação de reembolsos',
    href: '/dashboard/financeiro',
    cargosPermitidos: ['DONO', 'GERENTE', 'CAIXA'],
    icone: <DollarSign className="w-6 h-6 text-green-400" />,
  },
  {
    titulo: 'Dashboards Executivos',
    descricao: 'Markup, fluxo de caixa, tempo médio de bancada e relatórios',
    href: '/dashboard/executivo',
    cargosPermitidos: ['DONO', 'GERENTE'],
    icone: <BarChart3 className="w-6 h-6 text-purple-400" />,
  },
  {
    titulo: 'Equipe e Auditoria (ISO/LGPD)',
    descricao: 'Controle de acessos, trilhas de auditoria e alertas',
    href: '/dashboard/equipe',
    cargosPermitidos: ['DONO', 'GERENTE'],
    icone: <Users className="w-6 h-6 text-rose-400" />,
  },
];

async function DashboardConteudo() {
  await connection();

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { data: perfil } = await supabase
    .from('perfis_usuarios')
    .select('*, empresas(nome_fantasia)')
    .eq('id', user.id)
    .single();

  if (!perfil || perfil.ativo === false) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-red-500/30 p-6 rounded-xl max-w-md text-center">
          <ShieldAlert className="w-10 h-10 text-red-400 mx-auto mb-3" />
          <h2 className="font-bold text-lg">Acesso não autorizado ou inativo</h2>
          <p className="text-sm text-slate-400 mt-1">
            Sua conta não está vinculada ou foi desativada. Peça ao Dono ou Gerente para liberar
            seu acesso.
          </p>
        </div>
      </div>
    );
  }

  const cargo = perfil.cargo as CargoUsuario;
  const empresaNome = (perfil.empresas as { nome_fantasia: string })?.nome_fantasia;
  const modulosVisiveis = MODULOS.filter((m) => m.cargosPermitidos.includes(cargo));

  async function sair() {
    'use server';
    const sb = await createServerSupabase();
    await sb.auth.signOut();
    redirect('/login');
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
              {empresaNome}
            </span>
            <h1 className="text-base sm:text-lg font-bold leading-tight">Olá, {perfil.nome}</h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Botão clicável do Perfil e Segurança (2FA) */}
            <Link
              href="/dashboard/perfil"
              title="Acessar Meu Perfil e Segurança (2FA)"
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 hover:border-blue-500/50 transition group"
            >
              <UserCircle className="w-4 h-4 text-blue-400 group-hover:scale-105 transition" />
              <div className="text-left hidden sm:block">
                <span className="text-xs font-semibold text-slate-200 block leading-none">
                  Meu Perfil
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">{cargo}</span>
              </div>
              <span className="text-xs font-semibold text-slate-300 sm:hidden">{cargo}</span>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400/80" />
            </Link>

            <form action={sair}>
              <button
                type="submit"
                title="Sair do sistema"
                className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg transition"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </form>
          </div>
        </div>
      </header>

      <SegurancaSessao cargo={cargo} minutosInatividade={25} />

      <main className="max-w-6xl mx-auto px-4 py-8">
        <h2 className="text-sm font-medium text-slate-400 mb-4">
          Módulos disponíveis para o seu perfil
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {modulosVisiveis.map((mod) => (
            <a
              key={mod.href}
              href={mod.href}
              className="group p-5 bg-slate-900 border border-slate-800 hover:border-blue-500/50 rounded-2xl transition flex flex-col justify-between"
            >
              <div>
                <div className="p-3 bg-slate-950 rounded-xl w-fit mb-4 group-hover:scale-105 transition">
                  {mod.icone}
                </div>
                <h3 className="font-bold text-base text-slate-100 group-hover:text-blue-400 transition">
                  {mod.titulo}
                </h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{mod.descricao}</p>
              </div>
            </a>
          ))}
        </div>
      </main>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
          Carregando painel...
        </div>
      }
    >
      <DashboardConteudo />
    </Suspense>
  );
}
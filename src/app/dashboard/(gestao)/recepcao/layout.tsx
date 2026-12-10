import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { CargoUsuario } from '@/lib/types';

const CARGOS_PERMITIDOS_RECEPCAO: CargoUsuario[] = ['DONO', 'GERENTE', 'CAIXA'];

async function GuardiaoRecepcao({ children }: { children: React.ReactNode }) {
  await connection();

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: perfil } = await supabase
    .from('perfis_usuarios')
    .select('cargo, ativo')
    .eq('id', user.id)
    .single();

  if (
    !perfil ||
    !perfil.ativo ||
    !CARGOS_PERMITIDOS_RECEPCAO.includes(perfil.cargo as CargoUsuario)
  ) {
    redirect('/dashboard');
  }

  return <>{children}</>;
}

export default function RecepcaoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-live="polite"
          className="min-h-screen bg-slate-950 flex items-center justify-center text-sm text-slate-400"
        >
          Verificando permissões de acesso...
        </div>
      }
    >
      <GuardiaoRecepcao>{children}</GuardiaoRecepcao>
    </Suspense>
  );
}
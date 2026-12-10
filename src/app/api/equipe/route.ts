import { createClient } from '@supabase/supabase-js';
import { createServerSupabase } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    // 1. Verifica quem está fazendo o pedido (precisa ser DONO ou GERENTE logado)
    const supabaseUser = await createServerSupabase();
    const { data: { user } } = await supabaseUser.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    }

    const { data: perfilSolicitante } = await supabaseUser
      .from('perfis_usuarios')
      .select('empresa_id, cargo')
      .eq('id', user.id)
      .single();

    if (!perfilSolicitante || !['DONO', 'GERENTE'].includes(perfilSolicitante.cargo)) {
      return NextResponse.json({ error: 'Apenas Dono ou Gerente podem cadastrar equipe.' }, { status: 403 });
    }

    const { nome, email, senha, cargo } = await request.json();

    // Regra ISO 27001: Gerente não pode criar outro Dono
    if (perfilSolicitante.cargo === 'GERENTE' && cargo === 'DONO') {
      return NextResponse.json({ error: 'Gerentes não podem criar perfis de Dono.' }, { status: 403 });
    }

    // 2. Usa o cliente Admin no servidor para criar o login do funcionário sem deslogar o Dono
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { data: novoAuth, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: senha,
      email_confirm: true,
    });

    if (authError || !novoAuth.user) {
      return NextResponse.json({ error: authError?.message || 'Erro ao criar login.' }, { status: 400 });
    }

    // 3. Vincula o funcionário na tabela perfis_usuarios da mesma empresa
    const { error: perfilError } = await supabaseAdmin.from('perfis_usuarios').insert({
      id: novoAuth.user.id,
      empresa_id: perfilSolicitante.empresa_id,
      nome,
      cargo,
    });

    if (perfilError) {
      return NextResponse.json({ error: perfilError.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Erro interno no servidor.' }, { status: 500 });
  }
}
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createServerSupabase } from '@/lib/supabase/server';
import { validarEResolverTransicao } from '@/lib/maquina-estados-os';
import { CargoUsuario, StatusOS } from '@/lib/types';

const IdSchema = z.string().uuid('Identificador inválido');

async function obterContextoCompras() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error('Sessão expirada.');

  const { data: perfil } = await supabase
    .from('perfis_usuarios')
    .select('id, empresa_id, nome, cargo, ativo')
    .eq('id', user.id)
    .single();

  const permitidos: CargoUsuario[] = ['DONO', 'GERENTE', 'COMPRAS'];
  if (!perfil || !perfil.ativo || !permitidos.includes(perfil.cargo as CargoUsuario)) {
    throw new Error('Acesso negado: operação restrita ao setor de Compras ou Gerência.');
  }

  return { supabase, perfil };
}

export async function actionMarcarPecaComprada(solicitacaoId: string) {
  try {
    const { supabase, perfil } = await obterContextoCompras();
    const id = IdSchema.parse(solicitacaoId);

    const { error } = await supabase
      .from('solicitacoes_pecas')
      .update({ status: 'COMPRADA_EM_TRANSITO' })
      .eq('id', id)
      .eq('empresa_id', perfil.empresa_id)
      .eq('status', 'PENDENTE_COTACAO');

    if (error) return { ok: false, error: 'Não foi possível atualizar a solicitação.' };

    revalidatePath('/dashboard/compras');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro na operação.' };
  }
}

export async function actionConfirmarChegadaPecaELiberarBancada(solicitacaoId: string) {
  try {
    const { supabase, perfil } = await obterContextoCompras();
    const id = IdSchema.parse(solicitacaoId);

    const { data: peca } = await supabase
      .from('solicitacoes_pecas')
      .select('id, os_id, nome_peca, status')
      .eq('id', id)
      .eq('empresa_id', perfil.empresa_id)
      .single();

    if (!peca || peca.status === 'ENTREGUE_BANCADA') {
      return { ok: false, error: 'Solicitação não encontrada ou já entregue à bancada.' };
    }

    const { error: errPeca } = await supabase
      .from('solicitacoes_pecas')
      .update({ status: 'ENTREGUE_BANCADA' })
      .eq('id', id)
      .eq('empresa_id', perfil.empresa_id);

    if (errPeca) return { ok: false, error: 'Erro ao registrar recebimento da peça.' };

    const { count: pendentesRestantes } = await supabase
      .from('solicitacoes_pecas')
      .select('id', { count: 'exact', head: true })
      .eq('os_id', peca.os_id)
      .eq('empresa_id', perfil.empresa_id)
      .neq('status', 'ENTREGUE_BANCADA')
      .neq('status', 'CANCELADA');

    const { data: osAtual } = await supabase
      .from('ordens_servico')
      .select('id, numero_os, status')
      .eq('id', peca.os_id)
      .eq('empresa_id', perfil.empresa_id)
      .single();

    let liberouOS = false;

    if ((pendentesRestantes ?? 0) === 0 && osAtual?.status === 'COMPRAS_AGUARDANDO_PECA') {
      const transicao = validarEResolverTransicao({
        acao: 'CONFIRMAR_PECA_RECEBIDA',
        cargoUsuario: perfil.cargo as CargoUsuario,
        estadoAtual: osAtual.status as StatusOS,
      });

      if (!transicao.ok) return { ok: false, error: transicao.error };

      // Optimistic locking (.eq('status', osAtual.status))
      const { error: errOS } = await supabase
        .from('ordens_servico')
        .update({ status: transicao.novoStatus })
        .eq('id', peca.os_id)
        .eq('empresa_id', perfil.empresa_id)
        .eq('status', osAtual.status);

      if (errOS) return { ok: false, error: 'Conflito ao atualizar OS. Recarregue a página.' };

      liberouOS = true;

      await supabase.from('audit_logs').insert({
        empresa_id: perfil.empresa_id,
        usuario_id: perfil.id,
        tabela: 'ordens_servico',
        registro_id: peca.os_id,
        acao: 'PECA_RECEBIDA_LIBERADA_BANCADA',
        dados_anteriores: { status: osAtual.status },
        dados_novos: {
          numero_os: osAtual.numero_os,
          novo_status: transicao.novoStatus,
          peca_entregue: peca.nome_peca,
        },
      });
    }

    revalidatePath('/dashboard/compras');
    revalidatePath('/dashboard/bancada');
    return { ok: true, liberouOS, numeroOS: osAtual?.numero_os };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro ao liberar peça.' };
  }
}
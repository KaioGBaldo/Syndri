'use server';

import { revalidatePath } from 'next/cache';
import { createServerSupabase } from '@/lib/supabase/server';
import {
  ChecklistGarantiaSchema,
  SalvarLaudoISO9001Schema,
  SolicitarPecaSchema,
} from '@/lib/schemas/bancada.schema';
import { validarEResolverTransicao } from '@/lib/maquina-estados-os';
import { descriptografarSenhaAparelho } from '@/lib/crypto-os';
import { CargoUsuario, STATUS_OS_ENCERRADOS, StatusOS } from '@/lib/types';

async function obterContextoTecnico() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  const { data: perfil } = await supabase
    .from('perfis_usuarios')
    .select('id, empresa_id, nome, cargo, ativo')
    .eq('id', user.id)
    .single();

  const cargosPermitidos: CargoUsuario[] = ['DONO', 'GERENTE', 'TECNICO'];
  if (!perfil || !perfil.ativo || !cargosPermitidos.includes(perfil.cargo as CargoUsuario)) {
    throw new Error('Acesso negado: você não possui permissão operacional de bancada.');
  }

  return { supabase, perfil };
}

export async function actionRevelarSenhaAparelhoBancada(osId: string) {
  try {
    const { supabase, perfil } = await obterContextoTecnico();

    const { data: os } = await supabase
      .from('ordens_servico')
      .select('id, numero_os, status, senha_aparelho_temp')
      .eq('id', osId)
      .eq('empresa_id', perfil.empresa_id)
      .single();

    if (!os) {
      return { ok: false, error: 'Ordem de Serviço não encontrada.' };
    }

    if (STATUS_OS_ENCERRADOS.includes(os.status as StatusOS) || !os.senha_aparelho_temp) {
      return {
        ok: false,
        error: 'Nenhuma senha temporária cadastrada ou credencial já destruída (LGPD).',
      };
    }

    const senhaDecifrada = descriptografarSenhaAparelho(os.senha_aparelho_temp);

    await supabase.from('audit_logs').insert({
      empresa_id: perfil.empresa_id,
      usuario_id: perfil.id,
      tabela: 'ordens_servico',
      registro_id: osId,
      acao: 'VISUALIZACAO_SENHA_APARELHO_LGPD',
      dados_novos: {
        numero_os: os.numero_os,
        visualizado_por: perfil.nome,
        cargo: perfil.cargo,
      },
    });

    return { ok: true, senha: senhaDecifrada };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao acessar credencial do aparelho.';
    return { ok: false, error: msg };
  }
}

export async function actionRegistrarChecklistGarantia(osId: string, payload: unknown) {
  try {
    const { supabase, perfil } = await obterContextoTecnico();
    const dados = ChecklistGarantiaSchema.parse(payload);

    const { data: osAtual } = await supabase
      .from('ordens_servico')
      .select('id, numero_os, empresa_id, status, os_origem_garantia_id')
      .eq('id', osId)
      .eq('empresa_id', perfil.empresa_id)
      .single();

    if (!osAtual) {
      return { ok: false, error: 'Ordem de Serviço não encontrada.' };
    }

    if (STATUS_OS_ENCERRADOS.includes(osAtual.status as StatusOS)) {
      return { ok: false, error: 'Não é possível alterar conferência de garantia em OS encerrada.' };
    }

    const registroCompleto = {
      ...dados,
      conferido_por_nome: perfil.nome,
      conferido_por_cargo: perfil.cargo,
      conferido_em: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('ordens_servico')
      .update({
        checklist_garantia: registroCompleto,
      })
      .eq('id', osId)
      .eq('empresa_id', perfil.empresa_id);

    if (error) {
      return { ok: false, error: 'Erro ao salvar conferência de garantia.' };
    }

    await supabase.from('audit_logs').insert({
      empresa_id: perfil.empresa_id,
      usuario_id: perfil.id,
      tabela: 'ordens_servico',
      registro_id: osId,
      acao: 'CONFERENCIA_GARANTIA_BANCADA',
      dados_novos: {
        numero_os: osAtual.numero_os,
        ...registroCompleto,
      },
    });

    revalidatePath('/dashboard/bancada');
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Dados de garantia inválidos.';
    return { ok: false, error: msg };
  }
}

export async function actionSolicitarPecaBancada(payload: unknown) {
  try {
    const { supabase, perfil } = await obterContextoTecnico();
    const dados = SolicitarPecaSchema.parse(payload);

    const { data: osAtual } = await supabase
      .from('ordens_servico')
      .select('id, numero_os, empresa_id, status')
      .eq('id', dados.os_id)
      .eq('empresa_id', perfil.empresa_id)
      .single();

    if (!osAtual) {
      return { ok: false, error: 'Ordem de Serviço não encontrada.' };
    }

    const transicao = validarEResolverTransicao({
      acao: 'SOLICITAR_PECA_COMPRAS',
      cargoUsuario: perfil.cargo as CargoUsuario,
      estadoAtual: osAtual.status as StatusOS,
    });

    if (!transicao.ok) {
      return { ok: false, error: transicao.error };
    }

    const { error: errPeca } = await supabase.from('solicitacoes_pecas').insert({
      empresa_id: perfil.empresa_id,
      os_id: dados.os_id,
      solicitante_id: perfil.id,
      nome_peca: dados.nome_peca,
      especificacao_tecnica: dados.especificacao_tecnica || null,
      quantidade: dados.quantidade,
      urgencia: dados.urgencia,
      links_sugestao: dados.links_sugestao,
      status: 'PENDENTE_COTACAO',
    });

    if (errPeca) {
      return { ok: false, error: 'Não foi possível registrar a solicitação de peça.' };
    }

    // Optimistic locking (.eq('status', osAtual.status))
    const { data: atualizado, error: errUpdateOS } = await supabase
      .from('ordens_servico')
      .update({ status: transicao.novoStatus })
      .eq('id', dados.os_id)
      .eq('empresa_id', perfil.empresa_id)
      .eq('status', osAtual.status)
      .select('id')
      .maybeSingle();

    if (errUpdateOS || !atualizado) {
      return {
        ok: false,
        error: 'A OS foi alterada por outro usuário simultaneamente. Recarregue a página.',
      };
    }

    await supabase.from('audit_logs').insert({
      empresa_id: perfil.empresa_id,
      usuario_id: perfil.id,
      tabela: 'solicitacoes_pecas',
      registro_id: dados.os_id,
      acao: 'SOLICITACAO_PECA_COM_LINKS',
      dados_anteriores: { status: osAtual.status },
      dados_novos: {
        numero_os: osAtual.numero_os,
        novo_status: transicao.novoStatus,
        peca: dados.nome_peca,
        quantidade: dados.quantidade,
        links_sugestao: dados.links_sugestao,
      },
    });

    revalidatePath('/dashboard/bancada');
    revalidatePath('/dashboard/compras');
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao solicitar peça.';
    return { ok: false, error: msg };
  }
}

export async function actionSalvarLaudoEAvancarBancada(payload: unknown) {
  try {
    const { supabase, perfil } = await obterContextoTecnico();
    const dados = SalvarLaudoISO9001Schema.parse(payload);

    const { data: osAtual } = await supabase
      .from('ordens_servico')
      .select('id, numero_os, empresa_id, tecnico_inicial_id, status, laudo_estruturado')
      .eq('id', dados.os_id)
      .eq('empresa_id', perfil.empresa_id)
      .single();

    if (!osAtual) {
      return { ok: false, error: 'Ordem de Serviço não encontrada.' };
    }

    const transicao = validarEResolverTransicao({
      acao: dados.acao_bancada,
      cargoUsuario: perfil.cargo as CargoUsuario,
      estadoAtual: osAtual.status as StatusOS,
    });

    if (!transicao.ok) {
      return { ok: false, error: transicao.error };
    }

    const ehFinalizacaoReparo = transicao.exigeLaudoCompleto;
    const laudoAnterior = (osAtual.laudo_estruturado || {}) as Record<string, unknown>;
    const numeroLaudo =
      (laudoAnterior.numero_laudo as string) ||
      `LA-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${osAtual.numero_os}`;

    const laudoEstruturado = {
      ...laudoAnterior,
      numero_laudo: numeroLaudo,
      data_analise: new Date().toISOString(),
      tecnico_responsavel_nome: perfil.nome,
      tecnico_responsavel_cargo: perfil.cargo,
      laudo_finalizado: ehFinalizacaoReparo || Boolean(laudoAnterior.laudo_finalizado),
      diagnostico_previo_orcamento: dados.diagnostico_previo_orcamento || null,
      placa_mae_modelo_rev: dados.placa_mae_modelo_rev || null,
      cor_equipamento: dados.cor_equipamento || null,
      inspecao_externa: dados.inspecao_externa || null,
      inspecao_interna_itens: dados.inspecao_interna_itens,
      inspecao_interna_detalhes: dados.inspecao_interna_detalhes || null,
      diagnostico_itens: dados.diagnostico_itens,
      diagnostico_etapas_texto: dados.diagnostico_etapas_texto || null,
      servicos_realizados: dados.servicos_realizados,
      observacoes_tecnicas: dados.observacoes_tecnicas || null,
      conclusao_tecnica: dados.conclusao_tecnica || null,
    };

    const resumoPublico = ehFinalizacaoReparo
      ? [
          `LAUDO TÉCNICO Nº ${numeroLaudo} — Técnico: ${perfil.nome}`,
          dados.inspecao_externa ? `Inspeção Externa: ${dados.inspecao_externa}` : null,
          dados.inspecao_interna_detalhes
            ? `Inspeção Interna: ${dados.inspecao_interna_detalhes}`
            : null,
          `Conclusão Técnica: ${dados.conclusao_tecnica}`,
        ]
          .filter(Boolean)
          .join('\n\n')
      : [
          `AVALIAÇÃO TÉCNICA / ORÇAMENTO — Técnico: ${perfil.nome}`,
          dados.diagnostico_previo_orcamento ||
            dados.inspecao_interna_detalhes ||
            dados.conclusao_tecnica,
        ]
          .filter(Boolean)
          .join('\n\n');

    // Optimistic locking (.eq('status', osAtual.status))
    const { data: atualizado, error: errUpdate } = await supabase
      .from('ordens_servico')
      .update({
        tecnico_inicial_id: osAtual.tecnico_inicial_id || perfil.id,
        status: transicao.novoStatus,
        laudo_estruturado: laudoEstruturado,
        laudo_tecnico_publico: resumoPublico || null,
        fotos_bancada: dados.fotos,
      })
      .eq('id', dados.os_id)
      .eq('empresa_id', perfil.empresa_id)
      .eq('status', osAtual.status)
      .select('id')
      .maybeSingle();

    if (errUpdate || !atualizado) {
      return {
        ok: false,
        error: 'Conflito de atualização: esta OS mudou de etapa recentemente. Recarregue a tela.',
      };
    }

    await supabase.from('audit_logs').insert({
      empresa_id: perfil.empresa_id,
      usuario_id: perfil.id,
      tabela: 'ordens_servico',
      registro_id: dados.os_id,
      acao: ehFinalizacaoReparo
        ? 'EMISSAO_LAUDO_TECNICO_FINAL_ISO9001'
        : `ACAO_BANCADA_${dados.acao_bancada}`,
      dados_anteriores: { status: osAtual.status },
      dados_novos: {
        numero_os: osAtual.numero_os,
        numero_laudo: numeroLaudo,
        acao_executada: dados.acao_bancada,
        novo_status: transicao.novoStatus,
        laudo_finalizado: ehFinalizacaoReparo,
        qtd_fotos: dados.fotos.length,
      },
    });

    revalidatePath('/dashboard/bancada');
    revalidatePath('/dashboard/recepcao');
    revalidatePath('/dashboard/recepcao/ordens');
    return { ok: true, novoStatus: transicao.novoStatus };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro de validação nos dados técnicos.';
    return { ok: false, error: msg };
  }
}
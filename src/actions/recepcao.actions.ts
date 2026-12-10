'use server';

import { criptografarSenhaAparelho } from '@/lib/crypto-os';
import { revalidatePath } from 'next/cache';
import { createServerSupabase } from '@/lib/supabase/server';
import {
  AbrirOSSchema,
  CancelarOSSchema,
  NovoClienteSchema,
  EntregarOSSchema,
  AtualizarClienteSchema,
  AutorizarOrcamentoSchema,
} from '@/lib/schemas/recepcao.schema';
import { validarEResolverTransicao } from '@/lib/maquina-estados-os';
import { CargoUsuario, STATUS_OS_ENCERRADOS, StatusOS } from '@/lib/types';

const COLUNAS_OS_DTO = `
  id,
  numero_os,
  criado_em,
  status,
  equipamento_tipo,
  marca_modelo,
  numero_serie,
  defeito_relatado,
  checklist_entrada,
  valor_servicos,
  valor_pecas_cliente,
  valor_total,
  laudo_tecnico_publico,
  observacoes_cliente,
  garantia_ate,
  os_origem_garantia_id,
  retirado_por_nome,
  retirado_por_contato,
  motivo_cancelamento,
  cancelado_em,
  token_consulta,
  empresa:empresas(nome_fantasia, cnpj, telefone_whatsapp),
  cliente:clientes(nome, cpf_cnpj, telefone_whatsapp, pessoas_autorizadas),
  cancelador:perfis_usuarios!ordens_servico_cancelado_por_id_fkey(nome)
`;

async function obterContextoAutenticado(cargosPermitidos: CargoUsuario[]) {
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

  if (!perfil || !perfil.ativo || !cargosPermitidos.includes(perfil.cargo as CargoUsuario)) {
    throw new Error('Acesso negado para o seu nível de permissão.');
  }

  return { supabase, perfil };
}

export async function actionCadastrarCliente(payload: unknown) {
  try {
    const { supabase, perfil } = await obterContextoAutenticado([
      'DONO',
      'GERENTE',
      'CAIXA',
      'ATENDENTE',
    ]);
    const dadosValidados = NovoClienteSchema.parse(payload);

    const { error } = await supabase.from('clientes').insert({
      empresa_id: perfil.empresa_id,
      ...dadosValidados,
    });

    if (error) {
      return {
        ok: false,
        error: 'Não foi possível salvar o cliente. Verifique se o CPF já está cadastrado.',
      };
    }

    revalidatePath('/dashboard/recepcao/clientes');
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Dados inválidos.';
    return { ok: false, error: msg };
  }
}

export async function actionAtualizarCliente(payload: unknown) {
  try {
    const { supabase, perfil } = await obterContextoAutenticado([
      'DONO',
      'GERENTE',
      'CAIXA',
      'ATENDENTE',
    ]);
    const dadosValidados = AtualizarClienteSchema.parse(payload);
    const { id, ...camposAtualizacao } = dadosValidados;

    const { error } = await supabase
      .from('clientes')
      .update(camposAtualizacao)
      .eq('id', id)
      .eq('empresa_id', perfil.empresa_id);

    if (error) {
      return {
        ok: false,
        error:
          'Não foi possível atualizar o cadastro. Verifique se o CPF/CNPJ já pertence a outro cliente.',
      };
    }

    revalidatePath('/dashboard/recepcao/clientes');
    revalidatePath('/dashboard/recepcao');
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Dados inválidos para atualização.';
    return { ok: false, error: msg };
  }
}

export async function actionAbrirOrdemServico(payload: unknown) {
  try {
    const { supabase, perfil } = await obterContextoAutenticado([
      'DONO',
      'GERENTE',
      'CAIXA',
      'ATENDENTE',
    ]);
    const dados = AbrirOSSchema.parse(payload);

    let clienteIdFinal = dados.cliente_id;

    if (dados.novo_cliente) {
      const { data: novoCli, error: errCli } = await supabase
        .from('clientes')
        .insert({
          empresa_id: perfil.empresa_id,
          ...dados.novo_cliente,
        })
        .select('id')
        .single();

      if (errCli || !novoCli) {
        return {
          ok: false,
          error: 'Erro ao registrar cliente rápido. Verifique os dados informados.',
        };
      }
      clienteIdFinal = novoCli.id;
    }

    const { data: osCriada, error: errOS } = await supabase
      .from('ordens_servico')
      .insert({
        empresa_id: perfil.empresa_id,
        cliente_id: clienteIdFinal,
        os_origem_garantia_id: dados.os_origem_garantia_id || null,
        equipamento_tipo: dados.equipamento_tipo,
        marca_modelo: dados.marca_modelo,
        numero_serie: dados.numero_serie || null,
        senha_aparelho_temp: criptografarSenhaAparelho(dados.senha_aparelho_temp),
        checklist_entrada: dados.checklist_entrada,
        defeito_relatado: dados.defeito_relatado,
        status: 'BANCADA_ANALISE',
      })
      .select(COLUNAS_OS_DTO)
      .single();

    if (errOS || !osCriada) {
      return { ok: false, error: 'Falha ao gerar Ordem de Serviço.' };
    }

    revalidatePath('/dashboard/recepcao');
    revalidatePath('/dashboard/recepcao/ordens');
    revalidatePath('/dashboard/bancada');
    return { ok: true, os: osCriada };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro de validação ao abrir OS.';
    return { ok: false, error: msg };
  }
}

export async function actionCancelarOS(payload: unknown) {
  try {
    // Apenas DONO e GERENTE possuem autorização (RBAC estrito no servidor + máquina de estados)
    const { supabase, perfil } = await obterContextoAutenticado(['DONO', 'GERENTE']);
    const { os_id, motivo_cancelamento } = CancelarOSSchema.parse(payload);

    const { data: osAtual, error: errBusca } = await supabase
      .from('ordens_servico')
      .select('id, numero_os, status, empresa_id')
      .eq('id', os_id)
      .eq('empresa_id', perfil.empresa_id)
      .single();

    if (errBusca || !osAtual) {
      return { ok: false, error: 'Ordem de Serviço não encontrada.' };
    }

    const transicao = validarEResolverTransicao({
      acao: 'CANCELAR_OS',
      cargoUsuario: perfil.cargo as CargoUsuario,
      estadoAtual: osAtual.status as StatusOS,
    });

    if (!transicao.ok) {
      return { ok: false, error: transicao.error };
    }

    const { error } = await supabase
      .from('ordens_servico')
      .update({
        status: transicao.novoStatus,
        motivo_cancelamento,
      })
      .eq('id', os_id)
      .eq('empresa_id', perfil.empresa_id);

    if (error) {
      return { ok: false, error: `Não foi possível encerrar a OS: ${error.message}` };
    }

    revalidatePath('/dashboard/recepcao');
    revalidatePath('/dashboard/recepcao/ordens');
    revalidatePath('/dashboard/bancada');
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Operação não autorizada.';
    return { ok: false, error: msg };
  }
}

export async function actionEntregarOS(payload: unknown) {
  try {
    const { supabase, perfil } = await obterContextoAutenticado([
      'DONO',
      'GERENTE',
      'CAIXA',
      'ATENDENTE',
    ]);
    const { os_id, quem_retirou } = EntregarOSSchema.parse(payload);

    // Busca dados estritamente necessários no servidor (Zero Trust)
    const { data: osAtual, error: errBusca } = await supabase
      .from('ordens_servico')
      .select(
        'id, numero_os, status, os_origem_garantia_id, cliente:clientes(nome, cpf_cnpj, pessoas_autorizadas)'
      )
      .eq('id', os_id)
      .eq('empresa_id', perfil.empresa_id)
      .single();

    if (errBusca || !osAtual) {
      return { ok: false, error: 'Ordem de serviço não encontrada.' };
    }

    // Valida permissão e resolve status final automaticamente (CONCLUIDO_ENTREGUE, ENTREGUE_EM_GARANTIA ou DEVOLUCAO_SEM_REPARO)
    const transicao = validarEResolverTransicao({
      acao: 'REGISTRAR_ENTREGA_CLIENTE',
      cargoUsuario: perfil.cargo as CargoUsuario,
      estadoAtual: osAtual.status as StatusOS,
      ehGarantia: Boolean(osAtual.os_origem_garantia_id),
    });

    if (!transicao.ok) {
      return { ok: false, error: transicao.error };
    }

    const clienteInfo = osAtual.cliente as unknown as {
      nome: string;
      cpf_cnpj: string;
      pessoas_autorizadas: { nome: string; telefone: string }[];
    };

    let nomeRetirada = clienteInfo.nome;
    let contatoRetirada = `Titular - ${clienteInfo.cpf_cnpj}`;

    if (quem_retirou !== 'TITULAR') {
      const idx = Number(quem_retirou);
      const autorizado = clienteInfo.pessoas_autorizadas?.[idx];
      if (!autorizado) {
        return { ok: false, error: 'Pessoa autorizada inválida.' };
      }
      nomeRetirada = autorizado.nome;
      contatoRetirada = `Autorizado - ${autorizado.telefone}`;
    }

    const { data: osAtualizada, error: errUpdate } = await supabase
      .from('ordens_servico')
      .update({
        status: transicao.novoStatus,
        retirado_por_nome: nomeRetirada,
        retirado_por_contato: contatoRetirada,
      })
      .eq('id', os_id)
      .eq('empresa_id', perfil.empresa_id)
      .select(COLUNAS_OS_DTO)
      .single();

    if (errUpdate || !osAtualizada) {
      return { ok: false, error: `Erro ao registrar entrega: ${errUpdate?.message || ''}` };
    }

    await supabase.from('audit_logs').insert({
      empresa_id: perfil.empresa_id,
      usuario_id: perfil.id,
      tabela: 'ordens_servico',
      registro_id: os_id,
      acao: 'ENTREGA_EQUIPAMENTO_CLIENTE',
      dados_anteriores: { status: osAtual.status },
      dados_novos: {
        numero_os: osAtual.numero_os,
        novo_status: transicao.novoStatus,
        retirado_por: nomeRetirada,
        contato: contatoRetirada,
      },
    });

    revalidatePath('/dashboard/recepcao');
    revalidatePath('/dashboard/recepcao/ordens');
    revalidatePath('/dashboard/bancada');
    return { ok: true, os: osAtualizada };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao processar entrega.';
    return { ok: false, error: msg };
  }
}

export async function actionAutorizarOrcamentoELiberarBancada(payload: unknown) {
  try {
    const { supabase, perfil } = await obterContextoAutenticado([
      'DONO',
      'GERENTE',
      'CAIXA',
      'ATENDENTE',
    ]);
    const {
      os_id,
      decisao_cliente,
      valor_servicos,
      valor_pecas_cliente,
      observacao_negociacao,
    } = AutorizarOrcamentoSchema.parse(payload);

    // 1. Busca estado atual no servidor (Zero Trust)
    const { data: osAtual, error: errBusca } = await supabase
      .from('ordens_servico')
      .select(
        'id, empresa_id, numero_os, status, valor_servicos, valor_pecas_cliente, valor_total, observacoes_cliente'
      )
      .eq('id', os_id)
      .eq('empresa_id', perfil.empresa_id)
      .single();

    if (errBusca || !osAtual) {
      return { ok: false, error: 'Ordem de Serviço não encontrada.' };
    }

    if (STATUS_OS_ENCERRADOS.includes(osAtual.status as StatusOS)) {
      return { ok: false, error: 'Não é possível alterar valores de uma OS já encerrada.' };
    }

    // 2. Valida transição e resolve status automático (BANCADA_EM_REPARO ou DEVOLUCAO_SEM_REPARO)
    const acaoFluxo =
      decisao_cliente === 'APROVAR_ORCAMENTO'
        ? 'APROVAR_ORCAMENTO_CLIENTE'
        : 'RECUSAR_ORCAMENTO_CLIENTE';

    const transicao = validarEResolverTransicao({
      acao: acaoFluxo,
      cargoUsuario: perfil.cargo as CargoUsuario,
      estadoAtual: osAtual.status as StatusOS,
    });

    if (!transicao.ok) {
      return { ok: false, error: transicao.error };
    }

    // 3. Arredondamento financeiro seguro (2 casas decimais)
    const servicosFormatado =
      decisao_cliente === 'RECUSAR_ORCAMENTO' ? 0 : Math.round(valor_servicos * 100) / 100;
    const pecasFormatado =
      decisao_cliente === 'RECUSAR_ORCAMENTO' ? 0 : Math.round(valor_pecas_cliente * 100) / 100;
    const novoTotalCalculado = Math.round((servicosFormatado + pecasFormatado) * 100) / 100;

    const houveAlteracaoValor =
      Number(osAtual.valor_servicos || 0) !== servicosFormatado ||
      Number(osAtual.valor_pecas_cliente || 0) !== pecasFormatado;

    let observacaoAtualizada = osAtual.observacoes_cliente || '';
    const prefixoCarimbo =
      decisao_cliente === 'APROVAR_ORCAMENTO'
        ? '[Orçamento Aprovado pelo Cliente]'
        : '[Orçamento Recusado — Devolução sem Reparo]';

    if (observacao_negociacao && observacao_negociacao.trim().length > 0) {
      const carimbo = `${prefixoCarimbo} ${observacao_negociacao.trim()}`;
      observacaoAtualizada = observacaoAtualizada
        ? `${observacaoAtualizada}\n${carimbo}`
        : carimbo;
    } else if (decisao_cliente === 'RECUSAR_ORCAMENTO') {
      observacaoAtualizada = observacaoAtualizada
        ? `${observacaoAtualizada}\n${prefixoCarimbo}`
        : prefixoCarimbo;
    }

    // 4. Atualização atômica no banco
    const { data: osAtualizada, error: errUpdate } = await supabase
      .from('ordens_servico')
      .update({
        status: transicao.novoStatus,
        valor_servicos: servicosFormatado,
        valor_pecas_cliente: pecasFormatado,
        observacoes_cliente: observacaoAtualizada || null,
      })
      .eq('id', os_id)
      .eq('empresa_id', perfil.empresa_id)
      .select(COLUNAS_OS_DTO)
      .single();

    if (errUpdate || !osAtualizada) {
      return {
        ok: false,
        error: `Falha ao atualizar decisão comercial da OS: ${errUpdate?.message || 'Erro de permissão no banco.'}`,
      };
    }

    // 5. Trilha de Auditoria Imutável (ISO 27001 / Marco Civil)
    if (houveAlteracaoValor || osAtual.status !== transicao.novoStatus) {
      await supabase.from('audit_logs').insert({
        empresa_id: perfil.empresa_id,
        usuario_id: perfil.id,
        tabela: 'ordens_servico',
        registro_id: os_id,
        acao:
          decisao_cliente === 'APROVAR_ORCAMENTO'
            ? 'APROVACAO_ORCAMENTO_CLIENTE'
            : 'RECUSA_ORCAMENTO_DEVOLUCAO',
        dados_anteriores: {
          status: osAtual.status,
          valor_servicos: Number(osAtual.valor_servicos || 0),
          valor_pecas_cliente: Number(osAtual.valor_pecas_cliente || 0),
          valor_total: Number(osAtual.valor_total || 0),
        },
        dados_novos: {
          status: transicao.novoStatus,
          valor_servicos: servicosFormatado,
          valor_pecas_cliente: pecasFormatado,
          valor_total: novoTotalCalculado,
          justificativa: observacao_negociacao || prefixoCarimbo,
        },
      });
    }

    revalidatePath('/dashboard/recepcao');
    revalidatePath('/dashboard/recepcao/ordens');
    revalidatePath('/dashboard/bancada');
    return { ok: true, os: osAtualizada };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Operação não autorizada.';
    return { ok: false, error: msg };
  }
}
import { CargoUsuario, StatusOS } from './types';

export type AcaoFluxoOS =
  | 'ENVIAR_PARECER_ORCAMENTO'
  | 'SALVAR_RASCUNHO_TECNICO'
  | 'ENVIAR_TESTES_FINAIS'
  | 'CONCLUIR_REPARO_EMITIR_LAUDO'
  | 'SOLICITAR_PECA_COMPRAS'
  | 'CONFIRMAR_PECA_RECEBIDA'
  | 'APROVAR_ORCAMENTO_CLIENTE'
  | 'RECUSAR_ORCAMENTO_CLIENTE'
  | 'REGISTRAR_ENTREGA_CLIENTE'
  | 'CANCELAR_OS';

interface RegraTransicao {
  cargosPermitidos: CargoUsuario[];
  estadosOrigemPermitidos: StatusOS[];
  resolverDestino: (estadoAtual: StatusOS, ehGarantia?: boolean) => StatusOS;
  exigeLaudoCompleto?: boolean;
  descricaoAcao: string;
}

export const REGRAS_TRANSICAO_OS: Record<AcaoFluxoOS, RegraTransicao> = {
  ENVIAR_PARECER_ORCAMENTO: {
    cargosPermitidos: ['DONO', 'GERENTE', 'TECNICO'],
    estadosOrigemPermitidos: ['RECEPCAO_TRIAGEM', 'BANCADA_ANALISE'],
    resolverDestino: () => 'ORCAMENTO_AGUARDANDO_CLIENTE',
    descricaoAcao: 'Enviar Parecer Prévio p/ Orçamento (Comercial)',
  },
  SALVAR_RASCUNHO_TECNICO: {
    cargosPermitidos: ['DONO', 'GERENTE', 'TECNICO'],
    estadosOrigemPermitidos: ['BANCADA_ANALISE', 'BANCADA_EM_REPARO', 'BANCADA_TESTES_FINAIS'],
    resolverDestino: (estadoAtual) => estadoAtual,
    descricaoAcao: 'Salvar Anotações / Rascunho Técnico (Sem mudar etapa)',
  },
  ENVIAR_TESTES_FINAIS: {
    cargosPermitidos: ['DONO', 'GERENTE', 'TECNICO'],
    estadosOrigemPermitidos: ['BANCADA_EM_REPARO'],
    resolverDestino: () => 'BANCADA_TESTES_FINAIS',
    exigeLaudoCompleto: true,
    descricaoAcao: 'Concluir Bancada e Iniciar Testes Finais (Exige Laudo)',
  },
  CONCLUIR_REPARO_EMITIR_LAUDO: {
    cargosPermitidos: ['DONO', 'GERENTE', 'TECNICO'],
    estadosOrigemPermitidos: ['BANCADA_EM_REPARO', 'BANCADA_TESTES_FINAIS'],
    resolverDestino: () => 'PRONTO_AGUARDANDO_RETIRADA',
    exigeLaudoCompleto: true,
    descricaoAcao: 'Finalizar Reparo, Emitir Laudo ISO 9001 e Liberar Retirada',
  },
  SOLICITAR_PECA_COMPRAS: {
    cargosPermitidos: ['DONO', 'GERENTE', 'TECNICO'],
    estadosOrigemPermitidos: ['BANCADA_ANALISE', 'BANCADA_EM_REPARO'],
    resolverDestino: () => 'COMPRAS_AGUARDANDO_PECA',
    descricaoAcao: 'Solicitar Peça ao Setor de Compras',
  },
  CONFIRMAR_PECA_RECEBIDA: {
    cargosPermitidos: ['DONO', 'GERENTE', 'COMPRAS'],
    estadosOrigemPermitidos: ['COMPRAS_AGUARDANDO_PECA'],
    resolverDestino: () => 'BANCADA_EM_REPARO',
    descricaoAcao: 'Confirmar Recebimento de Peça e Devolver à Bancada',
  },
  APROVAR_ORCAMENTO_CLIENTE: {
    cargosPermitidos: ['DONO', 'GERENTE', 'CAIXA', 'ATENDENTE'],
    estadosOrigemPermitidos: ['ORCAMENTO_AGUARDANDO_CLIENTE', 'BANCADA_ANALISE'],
    resolverDestino: () => 'BANCADA_EM_REPARO',
    descricaoAcao: 'Cliente Aprovou Orçamento → Liberar Execução na Bancada',
  },
  RECUSAR_ORCAMENTO_CLIENTE: {
    cargosPermitidos: ['DONO', 'GERENTE', 'CAIXA', 'ATENDENTE'],
    estadosOrigemPermitidos: ['ORCAMENTO_AGUARDANDO_CLIENTE', 'BANCADA_ANALISE'],
    resolverDestino: () => 'DEVOLUCAO_SEM_REPARO',
    descricaoAcao: 'Cliente Recusou Orçamento → Liberar Devolução Sem Reparo',
  },
  REGISTRAR_ENTREGA_CLIENTE: {
    cargosPermitidos: ['DONO', 'GERENTE', 'CAIXA', 'ATENDENTE'],
    estadosOrigemPermitidos: ['PRONTO_AGUARDANDO_RETIRADA', 'DEVOLUCAO_SEM_REPARO'],
    resolverDestino: (estadoAtual, ehGarantia) => {
      if (ehGarantia) return 'ENTREGUE_EM_GARANTIA';
      if (estadoAtual === 'DEVOLUCAO_SEM_REPARO') return 'DEVOLUCAO_SEM_REPARO';
      return 'CONCLUIDO_ENTREGUE';
    },
    descricaoAcao: 'Documentar Saída / Entrega ao Cliente',
  },
  CANCELAR_OS: {
    cargosPermitidos: ['DONO', 'GERENTE'],
    estadosOrigemPermitidos: [
      'RECEPCAO_TRIAGEM',
      'BANCADA_ANALISE',
      'ORCAMENTO_AGUARDANDO_CLIENTE',
      'COMPRAS_AGUARDANDO_PECA',
      'BANCADA_EM_REPARO',
      'BANCADA_TESTES_FINAIS',
      'PRONTO_AGUARDANDO_RETIRADA',
      'DEVOLUCAO_SEM_REPARO',
    ],
    resolverDestino: () => 'CANCELADA',
    descricaoAcao: 'Cancelar Ordem de Serviço',
  },
};

export function validarEResolverTransicao(params: {
  acao: AcaoFluxoOS;
  cargoUsuario: CargoUsuario;
  estadoAtual: StatusOS;
  ehGarantia?: boolean;
}): { ok: true; novoStatus: StatusOS; exigeLaudoCompleto: boolean } | { ok: false; error: string } {
  const regra = REGRAS_TRANSICAO_OS[params.acao];

  if (!regra) {
    return { ok: false, error: 'Ação de fluxo desconhecida.' };
  }

  if (!regra.cargosPermitidos.includes(params.cargoUsuario)) {
    return {
      ok: false,
      error: `Acesso negado: o cargo ${params.cargoUsuario} não tem permissão para "${regra.descricaoAcao}".`,
    };
  }

  if (!regra.estadosOrigemPermitidos.includes(params.estadoAtual)) {
    return {
      ok: false,
      error: `Operação bloqueada: não é possível executar "${regra.descricaoAcao}" enquanto a OS está em "${params.estadoAtual}".`,
    };
  }

  return {
    ok: true,
    novoStatus: regra.resolverDestino(params.estadoAtual, params.ehGarantia),
    exigeLaudoCompleto: Boolean(regra.exigeLaudoCompleto),
  };
}
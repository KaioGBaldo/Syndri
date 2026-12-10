export type CargoUsuario = 'DONO' | 'GERENTE' | 'CAIXA' | 'ATENDENTE' | 'TECNICO' | 'COMPRAS';

export interface PerfilUsuario {
  id: string;
  empresa_id: string;
  nome: string;
  cargo: CargoUsuario;
  ativo: boolean;
}

export type StatusOS =
  | 'RECEPCAO_TRIAGEM'
  | 'BANCADA_ANALISE'
  | 'ORCAMENTO_AGUARDANDO_CLIENTE'
  | 'COMPRAS_AGUARDANDO_PECA'
  | 'BANCADA_EM_REPARO'
  | 'BANCADA_TESTES_FINAIS'
  | 'PRONTO_AGUARDANDO_RETIRADA'
  | 'DEVOLUCAO_SEM_REPARO'
  | 'CONCLUIDO_ENTREGUE'
  | 'ENTREGUE_EM_GARANTIA'
  | 'CANCELADA';

export const LABELS_STATUS_OS: Record<StatusOS, string> = {
  RECEPCAO_TRIAGEM: 'Recepção / Triagem',
  BANCADA_ANALISE: 'Bancada • Em Análise / Diagnóstico',
  ORCAMENTO_AGUARDANDO_CLIENTE: 'Comercial • Aguardando Aprovação',
  COMPRAS_AGUARDANDO_PECA: 'Compras • Aguardando Peça',
  BANCADA_EM_REPARO: 'Bancada • Em Reparo',
  BANCADA_TESTES_FINAIS: 'Bancada • Testes Finais',
  PRONTO_AGUARDANDO_RETIRADA: 'Pronto • Aguardando Retirada',
  DEVOLUCAO_SEM_REPARO: 'Devolução • Sem Reparo',
  CONCLUIDO_ENTREGUE: 'Concluído e Entregue',
  ENTREGUE_EM_GARANTIA: 'Entregue em Garantia',
  CANCELADA: 'Cancelada',
};

export const STATUS_OS_ENCERRADOS: StatusOS[] = [
  'CONCLUIDO_ENTREGUE',
  'ENTREGUE_EM_GARANTIA',
  'CANCELADA',
];

export const STATUS_OS_BANCADA_ATIVOS: StatusOS[] = [
  'RECEPCAO_TRIAGEM',
  'BANCADA_ANALISE',
  'BANCADA_EM_REPARO',
  'BANCADA_TESTES_FINAIS',
];

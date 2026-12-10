import { z } from 'zod';

export const ChecklistGarantiaSchema = z.object({
  motivo_retorno: z.enum([
    'MESMO_DEFEITO_REINCIDENTE',
    'DEFEITO_RELACIONADO_PECA_TROCADA',
    'NOVO_DEFEITO_INDEPENDENTE',
    'MAU_USO_QUEDA_LIQUIDO',
    'VIOLACAO_SELO_GARANTIA',
  ]),
  selo_integridade_intacto: z.boolean(),
  evidencia_mau_uso: z.boolean(),
  descricao_analise_garantia: z
    .string()
    .trim()
    .min(5, 'Descreva a avaliação inicial da garantia (mín. 5 caracteres)')
    .max(600),
  cobertura_aprovada: z.boolean(),
});

export const SolicitarPecaSchema = z.object({
  os_id: z.string().uuid('ID da OS inválido'),
  nome_peca: z.string().trim().min(2, 'Informe o nome ou código da peça').max(150),
  especificacao_tecnica: z.string().trim().max(400).optional().or(z.literal('')),
  quantidade: z.number().int().min(1).max(50).default(1),
  urgencia: z.enum(['NORMAL', 'ALTA', 'CRITICA']).default('NORMAL'),
  links_sugestao: z
    .array(
      z
        .string()
        .trim()
        .url('Informe uma URL válida iniciando com http:// ou https://')
        .refine((u) => u.startsWith('http://') || u.startsWith('https://'), 'Protocolo inválido')
    )
    .max(5, 'Máximo de 5 links sugeridos')
    .default([]),
});

export const ItemTabelaLaudoSchema = z.object({
  item: z.string().trim().min(1).max(150),
  resultado: z.string().trim().min(1).max(250),
});

export const FotoLaudoSchema = z.object({
  url_base64_ou_storage: z.string().min(10),
  legenda: z.string().trim().min(2, 'Informe a legenda da foto').max(150),
});

export const SalvarLaudoISO9001Schema = z
  .object({
    os_id: z.string().uuid('ID da OS inválido'),
    acao_bancada: z.enum([
      'ENVIAR_PARECER_ORCAMENTO',
      'SALVAR_RASCUNHO_TECNICO',
      'ENVIAR_TESTES_FINAIS',
      'CONCLUIR_REPARO_EMITIR_LAUDO',
    ]),
    diagnostico_previo_orcamento: z.string().trim().max(1000).optional().or(z.literal('')),
    placa_mae_modelo_rev: z.string().trim().max(150).optional().or(z.literal('')),
    cor_equipamento: z.string().trim().max(60).optional().or(z.literal('')),
    inspecao_externa: z.string().trim().max(600).optional().or(z.literal('')),
    inspecao_interna_itens: z.array(ItemTabelaLaudoSchema).max(15).default([]),
    inspecao_interna_detalhes: z.string().trim().max(1500).optional().or(z.literal('')),
    diagnostico_itens: z.array(ItemTabelaLaudoSchema).max(20).default([]),
    diagnostico_etapas_texto: z.string().trim().max(2500).optional().or(z.literal('')),
    servicos_realizados: z.array(ItemTabelaLaudoSchema).max(15).default([]),
    observacoes_tecnicas: z.string().trim().max(1500).optional().or(z.literal('')),
    conclusao_tecnica: z.string().trim().max(1500).optional().or(z.literal('')),
    fotos: z.array(FotoLaudoSchema).max(6, 'Máximo de 6 fotos por laudo').default([]),
  })
  .superRefine((dados, ctx) => {
    const ehFinalizacao =
      dados.acao_bancada === 'ENVIAR_TESTES_FINAIS' ||
      dados.acao_bancada === 'CONCLUIR_REPARO_EMITIR_LAUDO';

    if (ehFinalizacao) {
      if (!dados.conclusao_tecnica || dados.conclusao_tecnica.trim().length < 5) {
        ctx.addIssue({
          code: 'custom',
          path: ['conclusao_tecnica'],
          message:
            'A Conclusão Técnica do Laudo ISO 9001 é obrigatória ao finalizar o reparo.',
        });
      }
    } else if (dados.acao_bancada === 'ENVIAR_PARECER_ORCAMENTO') {
      if (!dados.diagnostico_previo_orcamento || dados.diagnostico_previo_orcamento.trim().length < 3) {
        ctx.addIssue({
          code: 'custom',
          path: ['diagnostico_previo_orcamento'],
          message: 'Informe o parecer prévio / diagnóstico antes de enviar para orçamento.',
        });
      }
    }
  });
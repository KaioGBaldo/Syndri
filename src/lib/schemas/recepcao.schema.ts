import { z } from 'zod';

const somenteDigitos = (val: string) => val.replace(/\D/g, '');

export const PessoaAutorizadaSchema = z.object({
  nome: z.string().trim().min(3, 'Nome do autorizado muito curto').max(120),
  telefone: z
    .string()
    .transform(somenteDigitos)
    .refine((v) => v.length >= 10 && v.length <= 11, 'Telefone do autorizado inválido'),
});

export const NovoClienteSchema = z.object({
  nome: z.string().trim().min(3, 'Nome completo obrigatório').max(150),
  cpf_cnpj: z
    .string()
    .transform(somenteDigitos)
    .refine(
      (v) => v.length === 11 || v.length === 14,
      'CPF (11 dígitos) ou CNPJ (14 dígitos) inválido'
    ),
  telefone_whatsapp: z
    .string()
    .transform(somenteDigitos)
    .refine((v) => v.length >= 10 && v.length <= 11, 'WhatsApp inválido'),
  cep: z
    .string()
    .optional()
    .transform((v) => (v ? somenteDigitos(v) : null))
    .refine((v) => !v || v.length === 8, 'CEP deve conter 8 dígitos'),
  email: z
    .string()
    .trim()
    .email('E-mail inválido')
    .max(150)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v ? v : null)),
  consentimento_marketing_lgpd: z.boolean().default(false),
  pessoas_autorizadas: z
    .array(PessoaAutorizadaSchema)
    .max(3, 'Máximo de 3 autorizados')
    .default([]),
});

export const ChecklistEntradaSchema = z.object({
  aparelho_liga: z.boolean(),
  categoria_detectada: z.enum(['MOBILE', 'CONSOLE', 'COMPUTADOR', 'OUTRO']).default('OUTRO'),
  testes_funcionais: z
    .record(z.string().max(60), z.string().trim().max(120))
    .optional()
    .default({}),
  pelicula_trincada: z.boolean().default(false),
  tela_trincada: z.boolean().default(false),
  marcas_carcaca: z.boolean().default(false),
  sinais_umidade: z.boolean().default(false),
  acessorios: z.string().trim().max(250).nullable().optional(),
});

export const AbrirOSSchema = z
  .object({
    cliente_id: z.string().uuid().optional(),
    novo_cliente: NovoClienteSchema.optional(),
    os_origem_garantia_id: z.string().uuid().nullable().optional(),
    equipamento_tipo: z.string().trim().min(2, 'Informe o tipo de equipamento').max(80),
    marca_modelo: z.string().trim().min(2, 'Informe a marca e modelo').max(120),
    numero_serie: z.string().trim().max(80).nullable().optional(),
    senha_aparelho_temp: z.string().trim().max(60).nullable().optional(),
    checklist_entrada: ChecklistEntradaSchema,
    defeito_relatado: z.string().trim().min(3, 'Descreva o defeito relatado').max(1000),
  })
  .refine((data) => Boolean(data.cliente_id || data.novo_cliente), {
    message: 'É obrigatório selecionar um cliente ou preencher o cadastro rápido.',
  });

export const CancelarOSSchema = z.object({
  os_id: z.string().uuid('ID da OS inválido'),
  motivo_cancelamento: z
    .string()
    .trim()
    .min(5, 'Informe uma justificativa detalhada (mínimo 5 caracteres)')
    .max(500),
});

export const EntregarOSSchema = z.object({
  os_id: z.string().uuid('ID da OS inválido'),
  quem_retirou: z.string().min(1, 'Selecione quem está retirando o equipamento'),
});

export const AtualizarClienteSchema = NovoClienteSchema.extend({
  id: z.string().uuid('ID do cliente inválido'),
});

export const AutorizarOrcamentoSchema = z.object({
  os_id: z.string().uuid('ID da OS inválido'),
  decisao_cliente: z.enum(['APROVAR_ORCAMENTO', 'RECUSAR_ORCAMENTO']),
  valor_servicos: z
    .number({ error: 'Valor de serviços inválido' })
    .min(0, 'O valor dos serviços não pode ser negativo')
    .max(999999.99, 'Valor excede o limite permitido'),
  valor_pecas_cliente: z
    .number({ error: 'Valor de peças inválido' })
    .min(0, 'O valor das peças não pode ser negativo')
    .max(999999.99, 'Valor excede o limite permitido'),
  observacao_negociacao: z.string().trim().max(300).optional().or(z.literal('')),
});
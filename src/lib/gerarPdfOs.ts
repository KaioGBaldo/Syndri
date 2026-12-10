import { jsPDF } from 'jspdf';
import { LABELS_STATUS_OS, StatusOS } from './types';
import { formatarCpfCnpj, formatarTelefone } from './mascaras';

export interface DadosPdfOS {
  id: string;
  numero_os: number;
  criado_em: string;
  status: StatusOS;
  equipamento_tipo: string;
  marca_modelo: string;
  numero_serie?: string | null;
  defeito_relatado: string;
  checklist_entrada: Record<string, unknown>;
  valor_servicos: number;
  valor_pecas_cliente: number;
  valor_total: number;
  laudo_tecnico_publico?: string | null;
  observacoes_cliente?: string | null;
  garantia_ate?: string | null;
  os_origem_garantia_id?: string | null;
  retirado_por_nome?: string | null;
  retirado_por_contato?: string | null;
  motivo_cancelamento?: string | null;
  cancelado_em?: string | null;
  cancelador?: { nome: string } | null;
  token_consulta: string;
  empresa: {
    nome_fantasia: string;
    cnpj: string;
    telefone_whatsapp?: string | null;
  };
  cliente: {
    nome: string;
    cpf_cnpj: string;
    telefone_whatsapp: string;
    pessoas_autorizadas?: { nome: string; telefone: string }[];
  };
}

export function baixarPdfOS(os: DadosPdfOS) {
  const doc = new jsPDF();
  let y = 18;

  // Cabeçalho da Empresa
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(os.empresa.nome_fantasia.toUpperCase(), 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `CNPJ: ${formatarCpfCnpj(os.empresa.cnpj)} | WhatsApp: ${
      os.empresa.telefone_whatsapp ? formatarTelefone(os.empresa.telefone_whatsapp) : 'N/A'
    }`,
    14,
    y
  );
  y += 8;

  // Título da OS
  doc.setDrawColor(180);
  doc.line(14, y, 196, y);
  y += 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(
    `ORDEM DE SERVIÇO #${os.numero_os}${os.os_origem_garantia_id ? ' (ATENDIMENTO EM GARANTIA)' : ''}`,
    14,
    y
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Data de Abertura: ${new Date(os.criado_em).toLocaleString('pt-BR')}`, 135, y);
  y += 6;
  doc.text(`Situação Atual: ${LABELS_STATUS_OS[os.status]}`, 14, y);
  y += 8;

  // Dados do Cliente
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('1. DADOS DO CLIENTE E AUTORIZADOS', 14, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Nome: ${os.cliente.nome}`, 14, y);
  doc.text(`CPF/CNPJ: ${formatarCpfCnpj(os.cliente.cpf_cnpj)}`, 125, y);
  y += 5;
  doc.text(`Telefone/WhatsApp: ${formatarTelefone(os.cliente.telefone_whatsapp)}`, 14, y);
  y += 5;

  if (os.cliente.pessoas_autorizadas && os.cliente.pessoas_autorizadas.length > 0) {
    const listaAut = os.cliente.pessoas_autorizadas
      .map((a) => `${a.nome} (${formatarTelefone(a.telefone)})`)
      .join(' | ');
    const linhasAut = doc.splitTextToSize(`Terceiros Autorizados p/ Retirada: ${listaAut}`, 180);
    doc.text(linhasAut, 14, y);
    y += linhasAut.length * 4.5;
  }
  y += 4;

  // Dados do Equipamento e Checklist
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('2. EQUIPAMENTO E CHECKLIST DE ENTRADA', 14, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Equipamento: ${os.equipamento_tipo} - ${os.marca_modelo}`, 14, y);
  doc.text(`Nº Série / IMEI: ${os.numero_serie || 'Não informado'}`, 125, y);
  y += 5;

  const chk = os.checklist_entrada || {};
  const testesObj = (chk.testes_funcionais as Record<string, string>) || {};
  const listaTestesFormatada = Object.entries(testesObj)
    .map(([k, v]) => `${k.replace(/_/g, ' ').toUpperCase()}: ${v}`)
    .join(' | ');

  const resumoChecklist = [
    `Aparelho Liga: ${chk.aparelho_liga ? 'Sim' : 'Não (Checklist encerrado na triagem inicial)'}`,
    chk.aparelho_liga && listaTestesFormatada ? `Testes Realizados: [${listaTestesFormatada}]` : null,
    chk.aparelho_liga ? `Película Trincada: ${chk.pelicula_trincada ? 'Sim' : 'Não'}` : null,
    chk.aparelho_liga ? `Tela Riscada/Trincada: ${chk.tela_trincada ? 'Sim' : 'Não'}` : null,
    chk.aparelho_liga ? `Marcas na Carcaça: ${chk.marcas_carcaca ? 'Sim' : 'Não'}` : null,
    chk.acessorios ? `Acessórios: ${chk.acessorios as string}` : null,
  ]
    .filter(Boolean)
    .join(' • ');

  const linhasChk = doc.splitTextToSize(`Checklist: ${resumoChecklist}`, 180);
  doc.text(linhasChk, 14, y);
  y += linhasChk.length * 4.5 + 2;

  const linhasDefeito = doc.splitTextToSize(`Defeito Relatado: ${os.defeito_relatado}`, 180);
  doc.text(linhasDefeito, 14, y);
  y += linhasDefeito.length * 4.5 + 5;

  // Laudo Técnico (se houver)
  if (os.laudo_tecnico_publico) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('3. PARECER / LAUDO TÉCNICO', 14, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const linhasLaudo = doc.splitTextToSize(os.laudo_tecnico_publico, 180);
    doc.text(linhasLaudo, 14, y);
    y += linhasLaudo.length * 4.5 + 4;
  }

  // Valores e Garantia
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('4. VALORES E GARANTIA', 14, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  if (os.status === 'DEVOLUCAO_SEM_REPARO') {
    doc.text('Devolução sem reparo aprovado — Isento de cobrança de serviço (Total: R$ 0,00)', 14, y);
    y += 5;
  } else {
    doc.text(
      `Serviços: R$ ${Number(os.valor_servicos).toFixed(2)} | Peças: R$ ${Number(
        os.valor_pecas_cliente
      ).toFixed(2)} | TOTAL: R$ ${Number(os.valor_total).toFixed(2)}`,
      14,
      y
    );
    y += 5;
  }

  if (os.garantia_ate && os.status !== 'DEVOLUCAO_SEM_REPARO' && os.status !== 'CANCELADA') {
    doc.setFont('helvetica', 'bold');
    doc.text(`GARANTIA VÁLIDA ATÉ: ${new Date(os.garantia_ate).toLocaleDateString('pt-BR')}`, 14, y);
    doc.setFont('helvetica', 'normal');
    y += 5;
  }

  if (os.retirado_por_nome) {
    doc.text(
      `Equipamento retirado por: ${os.retirado_por_nome} (${os.retirado_por_contato || 'Titular/Autorizado'})`,
      14,
      y
    );
    y += 5;
  }

  // Link de Consulta e Termo LGPD
  y += 4;
  doc.setFontSize(8);
  const urlConsulta =
    typeof window !== 'undefined' ? `${window.location.origin}/consulta/${os.token_consulta}` : '';
  doc.text(`Acompanhe online em: ${urlConsulta} (Informe os 4 últimos dígitos do seu CPF/CNPJ)`, 14, y);
  y += 5;
  const termoLgpd = doc.splitTextToSize(
    'LGPD (Lei 13.709/2018): Os dados coletados destinam-se exclusivamente à execução deste serviço e garantia legal. Eventual senha de desbloqueio fornecida é eliminada automaticamente na entrega do equipamento.',
    180
  );
  doc.text(termoLgpd, 14, y);
  y += termoLgpd.length * 4 + 14;

  // Assinaturas
  doc.line(14, y, 90, y);
  doc.line(115, y, 196, y);
  y += 4;
  doc.text('Assinatura do Cliente / Autorizado', 25, y);
  doc.text('Assinatura da Assistência Técnica', 130, y);

  doc.save(`OS_${os.numero_os}_${os.cliente.nome.replace(/\s+/g, '_')}.pdf`);
}
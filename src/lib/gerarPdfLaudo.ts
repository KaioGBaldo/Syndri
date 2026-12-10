import { jsPDF } from 'jspdf';
import { StatusOS } from './types';
import { formatarCpfCnpj, formatarTelefone } from './mascaras';

export interface ItemLaudoTabela {
  item: string;
  resultado: string;
}

export interface FotoLaudoItem {
  url_base64_ou_storage: string;
  storage_path?: string;
  legenda: string;
}

export interface DadosLaudoPdf {
  id: string;
  numero_os: number;
  criado_em: string;
  status: StatusOS;
  equipamento_tipo: string;
  marca_modelo: string;
  numero_serie?: string | null;
  defeito_relatado: string;
  laudo_estruturado: {
    numero_laudo?: string;
    data_analise?: string;
    tecnico_responsavel_nome?: string;
    tecnico_responsavel_cargo?: string;
    placa_mae_modelo_rev?: string | null;
    cor_equipamento?: string | null;
    inspecao_externa?: string | null;
    inspecao_interna_itens?: ItemLaudoTabela[];
    inspecao_interna_detalhes?: string | null;
    diagnostico_itens?: ItemLaudoTabela[];
    diagnostico_etapas_texto?: string | null;
    servicos_realizados?: ItemLaudoTabela[];
    observacoes_tecnicas?: string | null;
    conclusao_tecnica?: string | null;
  };
  fotos_bancada?: FotoLaudoItem[];
  empresa: {
    nome_fantasia: string;
    cnpj: string;
    telefone_whatsapp?: string | null;
  };
  cliente: {
    nome: string;
    cpf_cnpj: string;
    telefone_whatsapp: string;
    cep?: string | null;
  };
  tecnico?: {
    nome: string;
  } | null;
}

/**
 * Converte uma Signed URL do bucket privado (ou Data URL legado) para Data URL compatível com jsPDF
 */
async function carregarImagemComoDataUrl(
  fonte: string
): Promise<{ dataUrl: string; formato: 'JPEG' | 'PNG' | 'WEBP' } | null> {
  try {
    if (!fonte) return null;

    // Caso 1: Já é Base64 / Data URL (retrocompatibilidade)
    if (fonte.startsWith('data:image/')) {
      const formato = fonte.includes('image/png')
        ? 'PNG'
        : fonte.includes('image/webp')
          ? 'WEBP'
          : 'JPEG';
      return { dataUrl: fonte, formato };
    }

    // Caso 2: Signed URL HTTPS do bucket privado `laudos-fotos`
    if (fonte.startsWith('http://') || fonte.startsWith('https://')) {
      const resposta = await fetch(fonte);
      if (!resposta.ok) return null;

      const blob = await resposta.blob();
      const formato =
        blob.type === 'image/png'
          ? 'PNG'
          : blob.type === 'image/webp'
            ? 'WEBP'
            : 'JPEG';

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Falha ao converter blob da foto.'));
        };
        reader.onerror = () => reject(new Error('Erro na leitura da imagem.'));
        reader.readAsDataURL(blob);
      });

      return { dataUrl, formato };
    }

    return null;
  } catch {
    return null;
  }
}

export async function baixarPdfLaudoTecnico(os: DadosLaudoPdf) {
  const doc = new jsPDF();
  const l = os.laudo_estruturado || {};
  const numeroLaudo =
    l.numero_laudo ||
    `LA-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${os.numero_os}`;
  const dataAnalise = l.data_analise
    ? new Date(l.data_analise).toLocaleDateString('pt-BR')
    : new Date().toLocaleDateString('pt-BR');
  const tecnicoNome = l.tecnico_responsavel_nome || os.tecnico?.nome || 'Técnico Responsável';

  let y = 16;

  function verificarQuebraPagina(alturaNecessaria = 18) {
    if (y + alturaNecessaria > 278) {
      doc.addPage();
      y = 18;
    }
  }

  function desenharTituloSecao(titulo: string) {
    verificarQuebraPagina(14);
    doc.setFillColor(241, 245, 249);
    doc.rect(14, y - 4, 182, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(titulo, 16, y + 1);
    doc.setTextColor(0, 0, 0);
    y += 8;
  }

  function desenharTabelaItens(itens: ItemLaudoTabela[], cabecalhoCol1 = 'Item', cabecalhoCol2 = 'Resultado') {
    if (!itens || itens.length === 0) return;

    verificarQuebraPagina(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setDrawColor(203, 213, 225);
    doc.rect(14, y - 3.5, 92, 6);
    doc.rect(106, y - 3.5, 90, 6);
    doc.text(cabecalhoCol1, 16, y + 0.5);
    doc.text(cabecalhoCol2, 108, y + 0.5);
    y += 6;

    doc.setFont('helvetica', 'normal');
    for (const linha of itens) {
      const col1 = doc.splitTextToSize(linha.item, 88);
      const col2 = doc.splitTextToSize(linha.resultado, 86);
      const linhasMax = Math.max(col1.length, col2.length);
      const alturaLinha = linhasMax * 4.2 + 2.5;

      verificarQuebraPagina(alturaLinha + 2);
      doc.rect(14, y - 3.5, 92, alturaLinha);
      doc.rect(106, y - 3.5, 90, alturaLinha);
      doc.text(col1, 16, y);
      doc.text(col2, 108, y);
      y += alturaLinha;
    }
    y += 3;
  }

  // =========================================================================
  // CABEÇALHO DO LAUDO ISO 9001
  // =========================================================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(os.empresa.nome_fantasia.toUpperCase(), 14, y);

  doc.setFontSize(10);
  doc.text(`LAUDO TÉCNICO Nº ${numeroLaudo}`, 196, y, { align: 'right' });
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `CNPJ: ${formatarCpfCnpj(os.empresa.cnpj)} • WhatsApp: ${
      os.empresa.telefone_whatsapp ? formatarTelefone(os.empresa.telefone_whatsapp) : 'N/A'
    }`,
    14,
    y
  );
  doc.text(`OS Ref.: #${os.numero_os} • Data: ${dataAnalise}`, 196, y, { align: 'right' });
  y += 5;

  doc.setDrawColor(148, 163, 184);
  doc.line(14, y, 196, y);
  y += 7;

  // =========================================================================
  // 1. IDENTIFICAÇÃO DO CLIENTE E EQUIPAMENTO
  // =========================================================================
  desenharTituloSecao('1. IDENTIFICAÇÃO DO CLIENTE E DO EQUIPAMENTO');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Cliente: ${os.cliente.nome}`, 14, y);
  doc.text(`CPF/CNPJ: ${formatarCpfCnpj(os.cliente.cpf_cnpj)}`, 125, y);
  y += 4.5;

  doc.text(`Contato: ${formatarTelefone(os.cliente.telefone_whatsapp)}`, 14, y);
  doc.text(`Técnico Responsável: ${tecnicoNome}`, 125, y);
  y += 4.5;

  doc.text(`Equipamento: ${os.equipamento_tipo} — ${os.marca_modelo}`, 14, y);
  doc.text(`Nº Série / IMEI: ${os.numero_serie || 'N/A'}`, 125, y);
  y += 4.5;

  if (l.placa_mae_modelo_rev || l.cor_equipamento) {
    doc.text(`Placa-mãe / Rev.: ${l.placa_mae_modelo_rev || 'N/A'}`, 14, y);
    doc.text(`Cor: ${l.cor_equipamento || 'N/A'}`, 125, y);
    y += 4.5;
  }

  const defLinhas = doc.splitTextToSize(`Defeito Relatado na Entrada: ${os.defeito_relatado}`, 182);
  doc.text(defLinhas, 14, y);
  y += defLinhas.length * 4.2 + 4;

  // =========================================================================
  // 2. INSPEÇÃO EXTERNA
  // =========================================================================
  if (l.inspecao_externa) {
    desenharTituloSecao('2. INSPEÇÃO EXTERNA');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const linhasExt = doc.splitTextToSize(l.inspecao_externa, 182);
    verificarQuebraPagina(linhasExt.length * 4.2 + 4);
    doc.text(linhasExt, 14, y);
    y += linhasExt.length * 4.2 + 4;
  }

  // =========================================================================
  // 3. INSPEÇÃO INTERNA
  // =========================================================================
  if ((l.inspecao_interna_itens && l.inspecao_interna_itens.length > 0) || l.inspecao_interna_detalhes) {
    desenharTituloSecao('3. INSPEÇÃO INTERNA');
    if (l.inspecao_interna_itens) {
      desenharTabelaItens(l.inspecao_interna_itens, 'Componente / Ponto Verificado', 'Condição Encontrada');
    }
    if (l.inspecao_interna_detalhes) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const linhasInt = doc.splitTextToSize(l.inspecao_interna_detalhes, 182);
      verificarQuebraPagina(linhasInt.length * 4.2 + 4);
      doc.text(linhasInt, 14, y);
      y += linhasInt.length * 4.2 + 4;
    }
  }

  // =========================================================================
  // 4. PROCEDIMENTOS DE DIAGNÓSTICO E MEDIÇÕES
  // =========================================================================
  if ((l.diagnostico_itens && l.diagnostico_itens.length > 0) || l.diagnostico_etapas_texto) {
    desenharTituloSecao('4. PROCEDIMENTOS DE DIAGNÓSTICO E MEDIÇÕES');
    if (l.diagnostico_itens) {
      desenharTabelaItens(l.diagnostico_itens, 'Teste / Circuito Avaliado', 'Medição / Resultado');
    }
    if (l.diagnostico_etapas_texto) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const linhasDiag = doc.splitTextToSize(l.diagnostico_etapas_texto, 182);
      verificarQuebraPagina(linhasDiag.length * 4.2 + 4);
      doc.text(linhasDiag, 14, y);
      y += linhasDiag.length * 4.2 + 4;
    }
  }

  // =========================================================================
  // 5. SERVIÇOS E PROCEDIMENTOS REALIZADOS
  // =========================================================================
  if (l.servicos_realizados && l.servicos_realizados.length > 0) {
    desenharTituloSecao('5. SERVIÇOS E PROCEDIMENTOS EXECUTADOS');
    desenharTabelaItens(l.servicos_realizados, 'Procedimento Técnico', 'Status');
  }

  // =========================================================================
  // 6. OBSERVAÇÕES TÉCNICAS
  // =========================================================================
  if (l.observacoes_tecnicas) {
    desenharTituloSecao('6. OBSERVAÇÕES TÉCNICAS');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const linhasObs = doc.splitTextToSize(l.observacoes_tecnicas, 182);
    verificarQuebraPagina(linhasObs.length * 4.2 + 4);
    doc.text(linhasObs, 14, y);
    y += linhasObs.length * 4.2 + 4;
  }

  // =========================================================================
  // 7. CONCLUSÃO TÉCNICA
  // =========================================================================
  if (l.conclusao_tecnica) {
    desenharTituloSecao('7. CONCLUSÃO TÉCNICA PERICIAL');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    const linhasConc = doc.splitTextToSize(l.conclusao_tecnica, 182);
    verificarQuebraPagina(linhasConc.length * 4.2 + 6);
    doc.text(linhasConc, 14, y);
    doc.setFont('helvetica', 'normal');
    y += linhasConc.length * 4.2 + 5;
  }

  // =========================================================================
  // 8. REGISTRO FOTOGRÁFICO (SIGNED URLs DO BUCKET PRIVADO OU BASE64)
  // =========================================================================
  const fotosValidas = Array.isArray(os.fotos_bancada) ? os.fotos_bancada : [];
  if (fotosValidas.length > 0) {
    desenharTituloSecao('8. REGISTRO FOTOGRÁFICO DE BANCADA');

    let col = 0;
    const larguraFoto = 86;
    const alturaFoto = 56;

    for (let i = 0; i < fotosValidas.length; i++) {
      const foto = fotosValidas[i];
      const imgCarregada = await carregarImagemComoDataUrl(foto.url_base64_ou_storage);
      if (!imgCarregada) continue;

      if (col === 0) {
        verificarQuebraPagina(alturaFoto + 14);
      }

      const xPos = col === 0 ? 14 : 110;
      doc.addImage(imgCarregada.dataUrl, imgCarregada.formato, xPos, y, larguraFoto, alturaFoto);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      const legendaTexto = doc.splitTextToSize(
        `Fig. ${i + 1}: ${foto.legenda || 'Registro técnico'}`,
        larguraFoto
      );
      doc.text(legendaTexto, xPos, y + alturaFoto + 4);

      if (col === 1 || i === fotosValidas.length - 1) {
        y += alturaFoto + 12;
        col = 0;
      } else {
        col = 1;
      }
    }
  }

  // =========================================================================
  // ASSINATURA E VALIDAÇÃO ISO 9001
  // =========================================================================
  verificarQuebraPagina(28);
  y += 6;
  doc.setDrawColor(148, 163, 184);
  doc.line(14, y, 95, y);
  doc.line(115, y, 196, y);
  y += 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Responsável Técnico: ${tecnicoNome}`, 14, y);
  doc.text(`Cliente / Recebedor: ${os.cliente.nome}`, 115, y);

  doc.save(`Laudo_ISO9001_OS_${os.numero_os}.pdf`);
}
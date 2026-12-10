'use client';

import { useState } from 'react';
import {
  CargoUsuario,
  LABELS_STATUS_OS,
  STATUS_OS_ENCERRADOS,
  StatusOS,
} from '@/lib/types';
import { formatarCpfCnpj, formatarTelefone } from '@/lib/mascaras';
import { baixarPdfOS, DadosPdfOS } from '@/lib/gerarPdfOs';
import {
  actionAutorizarOrcamentoELiberarBancada,
  actionCancelarOS,
  actionEntregarOS,
} from '@/actions/recepcao.actions';
import {
  X,
  FileDown,
  Copy,
  CheckCircle2,
  Ban,
  ShieldAlert,
  Smartphone,
  User,
  Calendar,
  DollarSign,
  Wrench,
  XCircle,
  MessageCircle,
  Printer,
  AlertTriangle,
} from 'lucide-react';

interface ModalDetalhesOSProps {
  os: DadosPdfOS;
  cargoUsuario: CargoUsuario;
  onClose: () => void;
  onAtualizado: () => void;
}

export function ModalDetalhesOS({
  os,
  cargoUsuario,
  onClose,
  onAtualizado,
}: ModalDetalhesOSProps) {
  const [exibirAutorizacao, setExibirAutorizacao] = useState(false);
  const [valorServicosInput, setValorServicosInput] = useState<string>(
    Number(os.valor_servicos || 0).toFixed(2)
  );
  const [valorPecasInput, setValorPecasInput] = useState<string>(
    Number(os.valor_pecas_cliente || 0).toFixed(2)
  );
  const [decisaoCliente, setDecisaoCliente] = useState<'APROVAR_ORCAMENTO' | 'RECUSAR_ORCAMENTO'>(
    'APROVAR_ORCAMENTO'
  );
  const [observacaoNegociacao, setObservacaoNegociacao] = useState('');

  const [exibirEntrega, setExibirEntrega] = useState(false);
  const [quemRetirou, setQuemRetirou] = useState('TITULAR');

  const [exibirCancelamento, setExibirCancelamento] = useState(false);
  const [motivoCancelamento, setMotivoCancelamento] = useState('');

  const [erroAcao, setErroAcao] = useState('');
  const [processando, setProcessando] = useState(false);

  const podeCancelar = cargoUsuario === 'DONO' || cargoUsuario === 'GERENTE';
  const podeOperarRecepcao = ['DONO', 'GERENTE', 'CAIXA', 'ATENDENTE'].includes(cargoUsuario);

  const osEstaAberta = !STATUS_OS_ENCERRADOS.includes(os.status as StatusOS);
  const emFaseOrcamentoOuAutorizacao =
    podeOperarRecepcao &&
    (os.status === 'ORCAMENTO_AGUARDANDO_CLIENTE' || os.status === 'BANCADA_ANALISE');

  const prontaParaEntregaOuDevolucao =
    podeOperarRecepcao &&
    (os.status === 'PRONTO_AGUARDANDO_RETIRADA' || os.status === 'DEVOLUCAO_SEM_REPARO') &&
    !os.retirado_por_nome;

  // Cálculo de dias parada aguardando retirada (risco de abandono > 30 dias)
  const diasDesdeAbertura = Math.floor(
    (Date.now() - new Date(os.criado_em).getTime()) / (1000 * 60 * 60 * 24)
  );
  const alertaAbandono = prontaParaEntregaOuDevolucao && diasDesdeAbertura >= 30;

  const servicosNum = Math.max(0, parseFloat(valorServicosInput.replace(',', '.')) || 0);
  const pecasNum = Math.max(0, parseFloat(valorPecasInput.replace(',', '.')) || 0);
  const totalCalculado = decisaoCliente === 'RECUSAR_ORCAMENTO' ? 0 : servicosNum + pecasNum;

  // Link de WhatsApp contextual automático conforme status
  function gerarUrlWhatsApp() {
    const tel = (os.cliente?.telefone_whatsapp || '').replace(/\D/g, '');
    const linkConsulta =
      typeof window !== 'undefined' ? `${window.location.origin}/consulta/${os.token_consulta}` : '';
    const ultimos4 = (os.cliente?.cpf_cnpj || '').replace(/\D/g, '').slice(-4);

    let texto = `Olá, *${os.cliente?.nome}*! Aqui é da *${os.empresa?.nome_fantasia}* sobre a *OS #${os.numero_os}* (${os.equipamento_tipo} ${os.marca_modelo}).\n\n`;

    if (os.status === 'ORCAMENTO_AGUARDANDO_CLIENTE') {
      texto += `O diagnóstico técnico foi concluído e seu orçamento já está disponível para aprovação.\n`;
    } else if (os.status === 'PRONTO_AGUARDANDO_RETIRADA') {
      texto += `Boa notícia! Seu equipamento está *PRONTO* para retirada (Total: R$ ${Number(
        os.valor_total
      ).toFixed(2)}).\n`;
    } else if (os.status === 'DEVOLUCAO_SEM_REPARO') {
      texto += `Seu equipamento já está montado e disponível para retirada sem custo de reparo.\n`;
    } else {
      texto += `Status atual: *${LABELS_STATUS_OS[os.status]}*.\n`;
    }

    texto += `\nAcompanhe detalhes e laudo online: ${linkConsulta} (código: ${ultimos4})`;
    return `https://wa.me/55${tel}?text=${encodeURIComponent(texto)}`;
  }

  // Impressão de Etiqueta Térmica 50x30mm para colar no equipamento
  function imprimirEtiquetaBancada() {
    const janela = window.open('', '_blank', 'width=360,height=260');
    if (!janela) return;

    janela.document.write(`
      <html>
        <head>
          <title>Etiqueta OS #${os.numero_os}</title>
          <style>
            @page { size: 50mm 30mm; margin: 1.5mm; }
            body { font-family: Arial, sans-serif; font-size: 8px; margin: 0; padding: 2px; color: #000; }
            .topo { display: flex; justify-content: space-between; font-weight: bold; font-size: 10px; border-bottom: 1px solid #000; padding-bottom: 2px; }
            .linha { margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .defeito { margin-top: 2px; font-size: 7px; max-height: 18px; overflow: hidden; }
          </style>
        </head>
        <body onload="window.print(); window.close();">
          <div class="topo">
            <span>OS #${os.numero_os}</span>
            <span>${new Date(os.criado_em).toLocaleDateString('pt-BR')}</span>
          </div>
          <div class="linha"><strong>${os.cliente?.nome || ''}</strong></div>
          <div class="linha">${os.equipamento_tipo} - ${os.marca_modelo}</div>
          <div class="defeito">Def: ${os.defeito_relatado}</div>
        </body>
      </html>
    `);
    janela.document.close();
  }

  async function handleConfirmarDecisaoComercial(e: React.FormEvent) {
    e.preventDefault();
    setErroAcao('');
    setProcessando(true);

    const res = await actionAutorizarOrcamentoELiberarBancada({
      os_id: os.id,
      decisao_cliente: decisaoCliente,
      valor_servicos: servicosNum,
      valor_pecas_cliente: pecasNum,
      observacao_negociacao: observacaoNegociacao,
    });

    setProcessando(false);
    if (!res.ok) {
      setErroAcao(res.error || 'Erro ao registrar decisão do cliente.');
      return;
    }

    onAtualizado();
    onClose();
  }

  async function handleConfirmarEntrega() {
    setErroAcao('');
    setProcessando(true);

    const res = await actionEntregarOS({
      os_id: os.id,
      quem_retirou: quemRetirou,
    });

    setProcessando(false);
    if (!res.ok) {
      setErroAcao(res.error || 'Erro ao registrar entrega.');
      return;
    }

    if (res.os) {
      baixarPdfOS(res.os as unknown as DadosPdfOS);
    }

    onAtualizado();
    onClose();
  }

  async function handleConfirmarCancelamento(e: React.FormEvent) {
    e.preventDefault();
    setErroAcao('');
    setProcessando(true);

    const res = await actionCancelarOS({
      os_id: os.id,
      motivo_cancelamento: motivoCancelamento,
    });

    setProcessando(false);
    if (!res.ok) {
      setErroAcao(res.error || 'Erro ao cancelar OS.');
      return;
    }

    onAtualizado();
    onClose();
  }

  const chk = os.checklist_entrada || {};

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-os-titulo"
      className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl my-8">
        <div className="flex items-start justify-between border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 id="modal-os-titulo" className="text-lg font-bold text-white">
                Ordem de Serviço #{os.numero_os}
              </h2>
              <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                {LABELS_STATUS_OS[os.status]}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              Aberta em {new Date(os.criado_em).toLocaleString('pt-BR')} ({diasDesdeAbertura} dias)
            </p>
          </div>

          <button
            type="button"
            aria-label="Fechar detalhes da OS"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {alertaAbandono && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Alerta de Prazo de Retirada ({diasDesdeAbertura} dias):</strong> Notifique o
              cliente via WhatsApp e registre a tentativa de contato para respaldo legal.
            </span>
          </div>
        )}

        {erroAcao && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs"
          >
            {erroAcao}
          </div>
        )}

        {/* Dados Principais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
            <span className="text-slate-400 font-semibold flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-blue-400" /> Cliente
            </span>
            <p className="font-bold text-sm text-white">{os.cliente?.nome}</p>
            <p className="text-slate-400">
              CPF/CNPJ: {formatarCpfCnpj(os.cliente?.cpf_cnpj || '')}
            </p>
            <p className="text-slate-400">
              WhatsApp: {formatarTelefone(os.cliente?.telefone_whatsapp || '')}
            </p>
          </div>

          <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
            <span className="text-slate-400 font-semibold flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-emerald-400" /> Equipamento e Valores
            </span>
            <p className="font-bold text-sm text-white">
              {os.equipamento_tipo} — {os.marca_modelo}
            </p>
            <p className="text-slate-400">
              Serviços: R$ {Number(os.valor_servicos || 0).toFixed(2)} • Peças: R${' '}
              {Number(os.valor_pecas_cliente || 0).toFixed(2)}
            </p>
            <p className="text-emerald-400 font-bold text-sm">
              Total: R$ {Number(os.valor_total).toFixed(2)}
            </p>
          </div>
        </div>

        {/* Checklist e Defeito */}
        <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-2 text-xs">
          <span className="font-semibold text-slate-300 block">
            Checklist de Entrada & Defeito Relatado
          </span>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span
              className={`px-2 py-0.5 rounded ${
                chk.aparelho_liga
                  ? 'bg-emerald-500/10 text-emerald-400'
                  : 'bg-red-500/10 text-red-400'
              }`}
            >
              Liga: {chk.aparelho_liga ? 'Sim' : 'Não'}
            </span>
            {Boolean(chk.aparelho_liga) && (
              <>
                {Boolean(chk.pelicula_trincada) && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400">
                    Película trincada
                  </span>
                )}
                {Boolean(chk.tela_trincada) && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400">
                    Tela trincada
                  </span>
                )}
                {Boolean(chk.marcas_carcaca) && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400">
                    Marcas na carcaça
                  </span>
                )}
                {Boolean(chk.sinais_umidade) && (
                  <span className="px-2 py-0.5 rounded bg-red-500/10 text-red-400">
                    Sinais de umidade
                  </span>
                )}
              </>
            )}
          </div>
          <p className="text-slate-200 pt-1">
            <strong>Defeito:</strong> {os.defeito_relatado}
          </p>
        </div>

        {os.laudo_tecnico_publico && (
          <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl text-xs space-y-1">
            <span className="font-semibold text-blue-400 block">Parecer / Laudo Técnico</span>
            <p className="font-mono text-slate-300 whitespace-pre-line">
              {os.laudo_tecnico_publico}
            </p>
          </div>
        )}

        {os.observacoes_cliente && (
          <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300">
            <strong className="text-amber-400 block mb-0.5">
              Histórico Comercial / Observações:
            </strong>
            <p className="whitespace-pre-line">{os.observacoes_cliente}</p>
          </div>
        )}

        {os.retirado_por_nome && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-300">
            <strong>Saída Documentada:</strong> Retirado por {os.retirado_por_nome} (
            {os.retirado_por_contato}).
            {os.garantia_ate &&
              ` Garantia válida até ${new Date(os.garantia_ate).toLocaleDateString('pt-BR')}.`}
          </div>
        )}

        {/* PAINEL DE DECISÃO COMERCIAL */}
        {exibirAutorizacao && emFaseOrcamentoOuAutorizacao && (
          <form
            onSubmit={handleConfirmarDecisaoComercial}
            className="p-4 bg-slate-950 border border-amber-500/40 rounded-xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-amber-400 flex items-center gap-1.5">
                <DollarSign className="w-4 h-4" /> Registrar Resposta do Cliente
              </span>
              <span className="text-emerald-400 font-bold text-sm">
                Total Final: R$ {totalCalculado.toFixed(2)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDecisaoCliente('APROVAR_ORCAMENTO')}
                className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                  decisaoCliente === 'APROVAR_ORCAMENTO'
                    ? 'bg-emerald-600/20 border-emerald-500 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block text-xs">Cliente Aprovou</span>
                  <span className="text-[11px] opacity-80">Libera para execução na bancada</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDecisaoCliente('RECUSAR_ORCAMENTO')}
                className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                  decisaoCliente === 'RECUSAR_ORCAMENTO'
                    ? 'bg-orange-600/20 border-orange-500 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <XCircle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block text-xs">Cliente Recusou</span>
                  <span className="text-[11px] opacity-80">Move para Devolução Sem Reparo</span>
                </div>
              </button>
            </div>

            {decisaoCliente === 'APROVAR_ORCAMENTO' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-slate-400 mb-1">Valor Serviços (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={valorServicosInput}
                    onChange={(e) => setValorServicosInput(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm font-semibold text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Valor Peças Cliente (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={valorPecasInput}
                    onChange={(e) => setValorPecasInput(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm font-semibold text-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-slate-400 mb-1">Observação da Negociação</label>
              <input
                type="text"
                maxLength={300}
                value={observacaoNegociacao}
                onChange={(e) => setObservacaoNegociacao(e.target.value)}
                placeholder="Ex: Aprovado via WhatsApp..."
                className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setExibirAutorizacao(false)}
                className="px-3 py-1.5 bg-slate-800 rounded-lg"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={processando}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold text-white flex items-center gap-1.5"
              >
                <Wrench className="w-3.5 h-3.5" />
                {processando ? 'Atualizando...' : 'Confirmar Decisão'}
              </button>
            </div>
          </form>
        )}

        {/* PAINEL DE ENTREGA */}
        {exibirEntrega && (
          <div className="p-4 bg-slate-950 border border-emerald-500/40 rounded-xl space-y-3 text-xs">
            <label className="font-bold text-emerald-400 block">
              Documentar Saída do Equipamento (ISO 27001)
            </label>
            <select
              value={quemRetirou}
              onChange={(e) => setQuemRetirou(e.target.value)}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg"
            >
              <option value="TITULAR">Próprio Cliente: {os.cliente.nome}</option>
              {os.cliente.pessoas_autorizadas?.map((aut, idx) => (
                <option key={idx} value={String(idx)}>
                  Autorizado: {aut.nome} ({formatarTelefone(aut.telefone)})
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExibirEntrega(false)}
                className="px-3 py-1.5 bg-slate-800 rounded-lg"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmarEntrega}
                disabled={processando}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold"
              >
                {processando ? 'Processando...' : 'Confirmar Saída e Gerar PDF'}
              </button>
            </div>
          </div>
        )}

        {/* PAINEL DE CANCELAMENTO */}
        {exibirCancelamento && podeCancelar && (
          <form
            onSubmit={handleConfirmarCancelamento}
            className="p-4 bg-slate-950 border border-red-500/40 rounded-xl space-y-3 text-xs"
          >
            <label className="font-bold text-red-400 block">
              Encerrar / Cancelar OS (Auditoria Obrigatória LGPD & ISO 27001)
            </label>
            <textarea
              required
              minLength={5}
              rows={2}
              value={motivoCancelamento}
              onChange={(e) => setMotivoCancelamento(e.target.value)}
              placeholder="Descreva o motivo do encerramento..."
              className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExibirCancelamento(false)}
                className="px-3 py-1.5 bg-slate-800 rounded-lg"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={processando}
                className="px-4 py-1.5 bg-red-600 hover:bg-red-500 rounded-lg font-bold"
              >
                {processando ? 'Registrando...' : 'Confirmar Cancelamento'}
              </button>
            </div>
          </form>
        )}

        {/* BARRA INFERIOR DE AÇÕES */}
        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => baixarPdfOS(os)}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-medium flex items-center gap-1.5"
            >
              <FileDown className="w-4 h-4 text-emerald-400" /> PDF A4
            </button>
            <button
              type="button"
              onClick={imprimirEtiquetaBancada}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-medium flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4 text-cyan-400" /> Etiqueta
            </button>
            <a
              href={gerarUrlWhatsApp()}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 rounded-xl text-xs font-medium flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </a>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(
                  `${window.location.origin}/consulta/${os.token_consulta}`
                );
                alert('Link seguro copiado!');
              }}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-medium flex items-center gap-1.5"
            >
              <Copy className="w-4 h-4" /> Link
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {emFaseOrcamentoOuAutorizacao && !exibirAutorizacao && (
              <button
                type="button"
                onClick={() => {
                  setExibirEntrega(false);
                  setExibirCancelamento(false);
                  setExibirAutorizacao(true);
                }}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <DollarSign className="w-4 h-4" />
                Autorizar / Recusar Orçamento
              </button>
            )}

            {prontaParaEntregaOuDevolucao && !exibirEntrega && (
              <button
                type="button"
                onClick={() => {
                  setExibirAutorizacao(false);
                  setExibirCancelamento(false);
                  setExibirEntrega(true);
                }}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                {os.status === 'DEVOLUCAO_SEM_REPARO'
                  ? 'Registrar Devolução'
                  : 'Entregar Aparelho'}
              </button>
            )}

            {podeCancelar && osEstaAberta && !exibirCancelamento && (
              <button
                type="button"
                onClick={() => {
                  setExibirAutorizacao(false);
                  setExibirEntrega(false);
                  setExibirCancelamento(true);
                }}
                className="px-3.5 py-2 bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 rounded-xl text-xs font-medium flex items-center gap-1.5"
              >
                <Ban className="w-4 h-4" /> Cancelar OS
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { LABELS_STATUS_OS, StatusOS } from '@/lib/types';
import {
  ShieldCheck,
  Search,
  CheckCircle2,
  Clock,
  Wrench,
  Phone,
  PackageCheck,
  AlertCircle,
} from 'lucide-react';

interface DadosConsultaPublica {
  numero_os: number;
  empresa_nome: string;
  empresa_whatsapp: string | null;
  equipamento: string;
  status: StatusOS;
  valor_total: number;
  prazo_estimado: string | null;
  laudo_tecnico: string | null;
  observacoes_cliente: string | null;
  garantia_ate: string | null;
  atualizado_em: string;
}

export default function ConsultaPublicaPage() {
  const params = useParams();
  const token = params.token as string;
  const supabase = createClient();

  const [digitosCpf, setDigitosCpf] = useState('');
  const [dados, setDados] = useState<DadosConsultaPublica | null>(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  async function handleConsultar(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setCarregando(true);

    const { data, error } = await supabase.rpc('consultar_os_publica', {
      p_token: token,
      p_ultimos_4_cpf: digitosCpf,
    });

    if (error) {
      setErro('Código de verificação inválido. Confira os 4 últimos dígitos do seu CPF/CNPJ.');
      setCarregando(false);
      return;
    }

    setDados(data as DadosConsultaPublica);
    setCarregando(false);
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
        {!dados ? (
          <div>
            <div className="flex items-center gap-3 mb-5">
              <div className="p-3 bg-blue-600/20 text-blue-400 rounded-xl">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold">Acompanhamento de Ordem de Serviço</h1>
                <p className="text-xs text-slate-400">Verificação de segurança (LGPD)</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 mb-4 leading-relaxed">
              Para proteger seus dados e o laudo do seu equipamento, informe os{' '}
              <strong>4 últimos dígitos do CPF ou CNPJ</strong> cadastrado na abertura da OS.
            </p>

            {erro && (
              <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
                {erro}
              </div>
            )}

            <form onSubmit={handleConsultar} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  4 últimos dígitos do CPF/CNPJ
                </label>
                <input
                  type="text"
                  maxLength={4}
                  required
                  value={digitosCpf}
                  onChange={(e) => setDigitosCpf(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ex: 8900"
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-center text-lg font-mono tracking-widest focus:border-blue-500 outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={carregando || digitosCpf.length < 4}
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition"
              >
                <Search className="w-4 h-4" />
                {carregando ? 'Verificando...' : 'Consultar Meu Equipamento'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="border-b border-slate-800 pb-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-blue-400 uppercase">
                  {dados.empresa_nome}
                </span>
                <h1 className="text-xl font-bold">OS #{dados.numero_os}</h1>
                <p className="text-xs text-slate-400">{dados.equipamento}</p>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-400 block">Valor Total</span>
                <span className="text-lg font-bold text-emerald-400">
                  R$ {Number(dados.valor_total).toFixed(2)}
                </span>
              </div>
            </div>

            {/* Status Atual */}
            <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
              <div className="flex items-center gap-2 text-blue-400 font-semibold text-sm">
                <Wrench className="w-4 h-4" />
                <span>{LABELS_STATUS_OS[dados.status]}</span>
              </div>

              {dados.status === 'COMPRAS_AGUARDANDO_PECA' && (
                <p className="text-xs text-amber-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Aguardando chegada de peça / componente para continuidade do reparo.
                </p>
              )}

              {dados.status === 'ORCAMENTO_AGUARDANDO_CLIENTE' && (
                <p className="text-xs text-amber-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Orçamento disponível. Entre em contato pelo WhatsApp abaixo para autorizar o
                  serviço.
                </p>
              )}

              {(dados.status === 'PRONTO_AGUARDANDO_RETIRADA' ||
                dados.status === 'DEVOLUCAO_SEM_REPARO') && (
                <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                  <PackageCheck className="w-3.5 h-3.5" />
                  Seu equipamento já está disponível para retirada na recepção.
                </p>
              )}

              <p className="text-[11px] text-slate-500">
                Última atualização: {new Date(dados.atualizado_em).toLocaleString('pt-BR')}
              </p>
            </div>

            {/* Garantia (quando entregue) */}
            {dados.garantia_ate && (
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-emerald-400">Garantia Ativa</h3>
                  <p className="text-xs text-slate-300">
                    Cobertura válida até{' '}
                    <strong>{new Date(dados.garantia_ate).toLocaleDateString('pt-BR')}</strong>.
                  </p>
                </div>
              </div>
            )}

            {/* Laudo Técnico Disponibilizado */}
            {dados.laudo_tecnico && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-400 uppercase">
                  Parecer / Laudo Técnico
                </h3>
                <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-200 whitespace-pre-line">
                  {dados.laudo_tecnico}
                </div>
              </div>
            )}

            {dados.observacoes_cliente && (
              <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-xs text-blue-200">
                <strong>Observação:</strong> {dados.observacoes_cliente}
              </div>
            )}

            {dados.empresa_whatsapp && (
              <a
                href={`https://wa.me/55${dados.empresa_whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
                  `Olá! Estou acompanhando a OS #${dados.numero_os} (${dados.equipamento}).`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition"
              >
                <Phone className="w-4 h-4" />
                Falar com a Assistência no WhatsApp
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
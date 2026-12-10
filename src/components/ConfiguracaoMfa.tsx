'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  ShieldCheck,
  ShieldAlert,
  Smartphone,
  Copy,
  Check,
  Trash2,
  KeyRound,
  RefreshCw,
} from 'lucide-react';

interface FatorTotp {
  id: string;
  friendly_name?: string;
  status: 'verified' | 'unverified';
  created_at: string;
}

interface ConfiguracaoMfaProps {
  obrigatorio?: boolean;
  onStatusAtualizado?: (nivelAal2: boolean) => void;
}

export function ConfiguracaoMfa({
  obrigatorio = false,
  onStatusAtualizado,
}: ConfiguracaoMfaProps) {
  const supabase = createClient();

  const [carregando, setCarregando] = useState(true);
  const [nivelAtual, setNivelAtual] = useState<'aal1' | 'aal2' | null>(null);
  const [fatoresVerificados, setFatoresVerificados] = useState<FatorTotp[]>([]);

  // Estados do fluxo de Enroll (Novo QR Code)
  const [fatorPendenteId, setFatorPendenteId] = useState<string | null>(null);
  const [qrCodeSvg, setQrCodeSvg] = useState<string>('');
  const [segredoManual, setSegredoManual] = useState<string>('');
  const [codigoVerificacao, setCodigoVerificacao] = useState<string>('');
  const [copiado, setCopiado] = useState(false);

  const [processando, setProcessando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  async function carregarEstadoMfa() {
    setCarregando(true);
    setErro('');

    const [{ data: aalData }, { data: factorsData, error: errFactors }] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);

    if (errFactors) {
      setErro('Não foi possível consultar o status de autenticação em 2 fatores.');
      setCarregando(false);
      return;
    }

    const nivel = (aalData?.currentLevel as 'aal1' | 'aal2') || 'aal1';
    setNivelAtual(nivel);

    const verificados = (factorsData?.totp || []).filter(
      (f) => f.status === 'verified'
    ) as FatorTotp[];
    setFatoresVerificados(verificados);

    onStatusAtualizado?.(nivel === 'aal2');
    setCarregando(false);
  }

  useEffect(() => {
    carregarEstadoMfa();
  }, []);

  async function handleIniciarCadastroMfa() {
    setProcessando(true);
    setErro('');
    setSucesso('');

// Limpa fatores não verificados anteriores para evitar conflito de friendlyName
    const { data: existentes } = await supabase.auth.mfa.listFactors();
    const naoVerificados = (existentes?.all || []).filter(
      (f) => f.factor_type === 'totp' && f.status === 'unverified'
    );
    for (const f of naoVerificados) {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }

    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `GestaoOS-${new Date().toISOString().slice(0, 10)}`,
    });

    setProcessando(false);

    if (error || !data) {
      setErro(error?.message || 'Falha ao gerar QR Code de autenticação.');
      return;
    }

    setFatorPendenteId(data.id);
    setQrCodeSvg(data.totp.qr_code);
    setSegredoManual(data.totp.secret);
    setCodigoVerificacao('');
  }

  async function handleConfirmarCodigo(e: React.FormEvent) {
    e.preventDefault();
    if (!fatorPendenteId || codigoVerificacao.length !== 6) return;

    setProcessando(true);
    setErro('');

    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: fatorPendenteId,
      code: codigoVerificacao,
    });

    setProcessando(false);

    if (error) {
      setErro('Código inválido ou expirado. Aguarde o próximo ciclo do aplicativo e tente novamente.');
      return;
    }

    setFatorPendenteId(null);
    setQrCodeSvg('');
    setSegredoManual('');
    setCodigoVerificacao('');
    setSucesso('Autenticação em 2 Fatores (2FA) ativada! Sessão elevada para nível AAL2.');
    await carregarEstadoMfa();
  }

  async function handleRemoverFator(factorId: string) {
    if (
      !window.confirm(
        'Tem certeza que deseja desativar o 2FA? Perfis de Gestão (DONO/GERENTE) exigirão nova configuração.'
      )
    ) {
      return;
    }

    setProcessando(true);
    setErro('');
    setSucesso('');

    const { error } = await supabase.auth.mfa.unenroll({ factorId });

    if (error) {
      setProcessando(false);
      setErro(
        error.message ||
          'Para remover o 2FA, sua sessão precisa estar verificada em nível AAL2.'
      );
      return;
    }

    // Atualiza o token JWT para refletir a remoção
    await supabase.auth.refreshSession();
    setProcessando(false);
    setSucesso('Fator 2FA removido com sucesso.');
    await carregarEstadoMfa();
  }

  function copiarSegredo() {
    navigator.clipboard.writeText(segredoManual);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  if (carregando) {
    return (
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl text-xs text-slate-400">
        Verificando nível de segurança da conta (AAL)...
      </div>
    );
  }

  const possuiMfaAtivo = fatoresVerificados.length > 0;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-start gap-3">
          <div
            className={`p-2.5 rounded-xl ${
              possuiMfaAtivo && nivelAtual === 'aal2'
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-amber-500/15 text-amber-400'
            }`}
          >
            {possuiMfaAtivo && nivelAtual === 'aal2' ? (
              <ShieldCheck className="w-6 h-6" />
            ) : (
              <ShieldAlert className="w-6 h-6" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-bold text-base text-white">
                Autenticação em Dois Fatores (MFA / 2FA)
              </h2>
              <span
                className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${
                  nivelAtual === 'aal2'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                }`}
              >
                Sessão: {nivelAtual?.toUpperCase()}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Proteção adicional via aplicativo autenticador (Google Authenticator, Authy,
              Microsoft Authenticator ou 1Password).
            </p>
          </div>
        </div>
      </div>

      {obrigatorio && !possuiMfaAtivo && (
        <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300">
          <strong>Política de Segurança ISO 27001:</strong> Contas com cargo de{' '}
          <strong>DONO</strong> ou <strong>GERENTE</strong> devem manter o 2FA ativo para
          auditoria de logs, cancelamento de OS e gestão de equipe.
        </div>
      )}

      {erro && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs"
        >
          {erro}
        </div>
      )}

      {sucesso && (
        <div
          role="status"
          className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs"
        >
          {sucesso}
        </div>
      )}

      {/* ESTADO 1: 2FA JÁ ATIVO */}
      {possuiMfaAtivo && !fatorPendenteId && (
        <div className="space-y-3">
          {fatoresVerificados.map((fator) => (
            <div
              key={fator.id}
              className="p-4 bg-slate-950 border border-emerald-500/30 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 text-xs">
                <Smartphone className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <span className="font-bold text-white block">
                    Aplicativo Autenticador (TOTP)
                  </span>
                  <span className="text-slate-400">
                    Ativado em {new Date(fator.created_at).toLocaleDateString('pt-BR')}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={processando}
                onClick={() => handleRemoverFator(fator.id)}
                className="px-3 py-1.5 bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 rounded-lg text-xs font-medium flex items-center gap-1.5 transition self-start sm:self-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Desativar 2FA
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ESTADO 2: SEM 2FA E FORA DO WIZARD */}
      {!possuiMfaAtivo && !fatorPendenteId && (
        <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs space-y-1">
            <span className="font-bold text-slate-200 block">
              Nenhum autenticador vinculado à sua conta
            </span>
            <span className="text-slate-400 block">
              Leva menos de 1 minuto para escanear o QR Code com o celular.
            </span>
          </div>

          <button
            type="button"
            disabled={processando}
            onClick={handleIniciarCadastroMfa}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-xl text-xs font-bold text-white flex items-center gap-2 shrink-0 transition"
          >
            <KeyRound className="w-4 h-4" />
            {processando ? 'Gerando QR Code...' : 'Configurar 2FA Agora'}
          </button>
        </div>
      )}

      {/* ESTADO 3: WIZARD DE PAREAMENTO (QR CODE + CÓDIGO 6 DÍGITOS) */}
      {fatorPendenteId && qrCodeSvg && (
        <form
          onSubmit={handleConfirmarCodigo}
          className="p-5 bg-slate-950 border border-blue-500/40 rounded-2xl space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-5 flex flex-col items-center justify-center bg-white p-3 rounded-xl">
              <img
                src={qrCodeSvg}
                alt="QR Code para configuração de autenticação em 2 fatores"
                className="w-44 h-44"
              />
            </div>

            <div className="md:col-span-7 space-y-3">
              <h3 className="font-bold text-sm text-white">
                1. Escaneie o QR Code no aplicativo autenticador
              </h3>
              <p className="text-slate-400 leading-relaxed">
                Abra o <strong>Google Authenticator</strong>, <strong>Authy</strong> ou{' '}
                <strong>Microsoft Authenticator</strong>, toque em adicionar conta (+) e aponte a
                câmera para o código ao lado.
              </p>

              <div className="space-y-1">
                <span className="text-[11px] text-slate-400 block">
                  Ou digite a chave secreta manualmente:
                </span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg font-mono text-[11px] text-cyan-400 break-all">
                    {segredoManual}
                  </code>
                  <button
                    type="button"
                    onClick={copiarSegredo}
                    className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-200 transition"
                    title="Copiar chave secreta"
                  >
                    {copiado ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-2 space-y-1.5">
                <label
                  htmlFor="input-codigo-totp"
                  className="font-bold text-slate-200 block"
                >
                  2. Digite o código de 6 dígitos gerado pelo app *
                </label>
                <input
                  id="input-codigo-totp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={codigoVerificacao}
                  onChange={(e) => setCodigoVerificacao(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-center text-lg font-mono tracking-[0.4em] text-white focus:border-blue-500 outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                setFatorPendenteId(null);
                setQrCodeSvg('');
                setSegredoManual('');
              }}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={processando || codigoVerificacao.length !== 6}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-xl font-bold text-white flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${processando ? 'animate-spin' : ''}`} />
              {processando ? 'Validando...' : 'Verificar e Ativar 2FA'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Wrench, ShieldCheck, ArrowLeft } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  // Estados da Etapa 2 (Desafio MFA / 2FA)
  const [etapaMfa, setEtapaMfa] = useState(false);
  const [fatorTotpId, setFatorTotpId] = useState('');
  const [codigoMfa, setCodigoMfa] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setCarregando(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: senha,
    });

    if (error) {
      setErro('E-mail ou senha inválidos.');
      setCarregando(false);
      return;
    }

    // Verifica se a conta exige elevação para nível AAL2 (2FA ativo)
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

    if (aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2') {
      const { data: fatores } = await supabase.auth.mfa.listFactors();
      const fatorAtivo = fatores?.totp?.find((f) => f.status === 'verified');

      if (fatorAtivo) {
        setFatorTotpId(fatorAtivo.id);
        setEtapaMfa(true);
        setCarregando(false);
        return;
      }
    }

    router.push('/dashboard');
    router.refresh();
  }

  async function handleVerificarMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!fatorTotpId || codigoMfa.length !== 6) return;

    setErro('');
    setCarregando(true);

    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: fatorTotpId,
      code: codigoMfa,
    });

    if (error) {
      setErro('Código 2FA inválido ou expirado. Confira o aplicativo autenticador.');
      setCarregando(false);
      return;
    }

    router.push('/dashboard');
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="p-3 bg-blue-600/20 text-blue-400 rounded-xl mb-3">
            {etapaMfa ? <ShieldCheck className="w-7 h-7" /> : <Wrench className="w-7 h-7" />}
          </div>
          <h1 className="text-xl font-bold">
            {etapaMfa ? 'Verificação em Dois Fatores' : 'Acesso ao Sistema'}
          </h1>
          <p className="text-sm text-slate-400">
            {etapaMfa
              ? 'Digite o código de 6 dígitos do seu aplicativo autenticador'
              : 'Gestão Automatizada de OS e Garantias'}
          </p>
        </div>

        {erro && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm"
          >
            {erro}
          </div>
        )}

        {!etapaMfa ? (
          <>
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Senha</label>
                <input
                  type="password"
                  required
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm focus:border-blue-500 outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={carregando}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg font-medium text-sm transition"
              >
                {carregando ? 'Autenticando...' : 'Entrar'}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-slate-400">
              Ainda não cadastrou sua assistência?{' '}
              <Link href="/cadastro-empresa" className="text-blue-400 hover:underline">
                Criar conta empresarial
              </Link>
            </p>
          </>
        ) : (
          <form onSubmit={handleVerificarMfa} className="space-y-4">
            <div>
              <label
                htmlFor="codigo-mfa-login"
                className="block text-xs font-medium text-slate-400 mb-1.5 text-center"
              >
                Código de Segurança (6 dígitos)
              </label>
              <input
                id="codigo-mfa-login"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                autoFocus
                value={codigoMfa}
                onChange={(e) => setCodigoMfa(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-center text-xl font-mono tracking-[0.4em] focus:border-blue-500 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={carregando || codigoMfa.length < 6}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg font-bold text-sm transition"
            >
              {carregando ? 'Validando código...' : 'Confirmar e Acessar Painel'}
            </button>

            <button
              type="button"
              onClick={async () => {
                await supabase.auth.signOut();
                setEtapaMfa(false);
                setCodigoMfa('');
                setErro('');
              }}
              className="w-full py-2 text-xs text-slate-400 hover:text-white flex items-center justify-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar e entrar com outra conta
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ShieldAlert, Lock } from 'lucide-react';

interface SegurancaSessaoProps {
  cargo: string;
  minutosInatividade?: number;
}

export function SegurancaSessao({ cargo, minutosInatividade = 25 }: SegurancaSessaoProps) {
  const router = useRouter();
  const supabase = createClient();
  const [mfaPendente, setMfaPendente] = useState(false);

  // 1. Exigência de MFA (2FA) para DONO e GERENTE
  useEffect(() => {
    async function verificarMfaGestao() {
      if (cargo !== 'DONO' && cargo !== 'GERENTE') return;

      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (data && data.currentLevel !== 'aal2') {
        setMfaPendente(true);
      }
    }
    verificarMfaGestao();
  }, [cargo, supabase]);

  // 2. Timeout automático por inatividade (terminais compartilhados de balcão/bancada)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    const encerrarPorInatividade = async () => {
      await supabase.auth.signOut();
      router.replace('/login?motivo=inatividade');
    };

    const reiniciarTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(encerrarPorInatividade, minutosInatividade * 60 * 1000);
    };

    const eventos = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    eventos.forEach((ev) => window.addEventListener(ev, reiniciarTimer, { passive: true }));
    reiniciarTimer();

    return () => {
      clearTimeout(timer);
      eventos.forEach((ev) => window.removeEventListener(ev, reiniciarTimer));
    };
  }, [minutosInatividade, router, supabase]);

  if (!mfaPendente) return null;

  return (
    <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-2.5 text-xs text-amber-200 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          <strong>Segurança Administrativa ({cargo}):</strong> Ative a Autenticação em 2 Etapas
          (MFA/2FA) no seu perfil para proteger aprovações financeiras e cancelamentos.
        </span>
      </div>
      <a
        href="/dashboard/equipe"
        className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-bold flex items-center gap-1 shrink-0"
      >
        <Lock className="w-3 h-3" /> Configurar 2FA
      </a>
    </div>
  );
}
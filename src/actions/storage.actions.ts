'use server';

import crypto from 'crypto';
import { createServerSupabase } from '@/lib/supabase/server';
import { CargoUsuario } from '@/lib/types';

function detectarMimeReal(buffer: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47)
    return 'image/png';
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  )
    return 'image/webp';

  return null;
}

export async function actionUploadFotoLaudo(formData: FormData) {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: 'Sessão expirada.' };

    const { data: perfil } = await supabase
      .from('perfis_usuarios')
      .select('empresa_id, cargo, ativo')
      .eq('id', user.id)
      .single();

    const permitidos: CargoUsuario[] = ['DONO', 'GERENTE', 'TECNICO'];
    if (!perfil || !perfil.ativo || !permitidos.includes(perfil.cargo as CargoUsuario)) {
      return { ok: false, error: 'Sem permissão para anexar fotos técnicas.' };
    }

    const arquivo = formData.get('arquivo') as File | null;
    const osId = String(formData.get('os_id') || '');
    if (!arquivo || !osId) return { ok: false, error: 'Arquivo ou OS não informados.' };

    if (arquivo.size > 3 * 1024 * 1024) {
      return { ok: false, error: 'A imagem excede o limite de 3 MB.' };
    }

    const arrayBuffer = await arquivo.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const mimeReal = detectarMimeReal(buffer);

    if (!mimeReal) {
      return { ok: false, error: 'Formato inválido. Envie apenas JPEG, PNG ou WebP reais.' };
    }

    const ext = mimeReal === 'image/png' ? 'png' : mimeReal === 'image/webp' ? 'webp' : 'jpg';
    const caminho = `${perfil.empresa_id}/${osId}/${crypto.randomUUID()}.${ext}`;

    const { error: errUpload } = await supabase.storage
      .from('laudos-fotos')
      .upload(caminho, buffer, { contentType: mimeReal, upsert: false });

    if (errUpload) {
      return { ok: false, error: 'Falha ao armazenar imagem no servidor.' };
    }

    const { data: signed } = await supabase.storage
      .from('laudos-fotos')
      .createSignedUrl(caminho, 3600); // Válida por 1 hora

    return {
      ok: true,
      storagePath: caminho,
      signedUrl: signed?.signedUrl || '',
    };
  } catch {
    return { ok: false, error: 'Erro interno no upload da imagem.' };
  }
}

export async function actionRenovarSignedUrlsFotos(paths: string[]) {
  try {
    if (!Array.isArray(paths) || paths.length === 0) {
      return { ok: true, urls: {} as Record<string, string> };
    }

    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: 'Sessão expirada.' };

    const { data: perfil } = await supabase
      .from('perfis_usuarios')
      .select('empresa_id, ativo')
      .eq('id', user.id)
      .single();

    if (!perfil || !perfil.ativo) {
      return { ok: false, error: 'Acesso negado.' };
    }

    // Filtra apenas caminhos pertencentes à empresa logada (isolamento multi-tenant)
    const caminhosSeguros = paths.filter((p) => p.startsWith(`${perfil.empresa_id}/`));
    if (caminhosSeguros.length === 0) {
      return { ok: true, urls: {} as Record<string, string> };
    }

    const { data, error } = await supabase.storage
      .from('laudos-fotos')
      .createSignedUrls(caminhosSeguros, 3600);

    if (error || !data) {
      return { ok: false, error: 'Não foi possível renovar URLs das imagens.' };
    }

    const mapaUrls: Record<string, string> = {};
    for (const item of data) {
      if (item.path && item.signedUrl) {
        mapaUrls[item.path] = item.signedUrl;
      }
    }

    return { ok: true, urls: mapaUrls };
  } catch {
    return { ok: false, error: 'Erro interno ao renovar URLs das fotos.' };
  }
}
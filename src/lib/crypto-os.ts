import crypto from 'crypto';

const ALGORITMO = 'aes-256-gcm';

function obterChave(): Buffer {
  const hex = process.env.OS_ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error('OS_ENCRYPTION_KEY inválida ou ausente no servidor (exige 64 chars hex).');
  }
  return Buffer.from(hex, 'hex');
}

export function criptografarSenhaAparelho(textoPlano?: string | null): string | null {
  if (!textoPlano || !textoPlano.trim()) return null;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITMO, obterChave(), iv);

  const criptografado = Buffer.concat([
    cipher.update(textoPlano.trim(), 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${criptografado.toString('hex')}`;
}

export function descriptografarSenhaAparelho(payloadCifrado?: string | null): string | null {
  if (!payloadCifrado) return null;

  // Compatibilidade caso exista registro legado em texto plano
  const partes = payloadCifrado.split(':');
  if (partes.length !== 3) return payloadCifrado;

  const [ivHex, tagHex, dadosHex] = partes;
  const decipher = crypto.createDecipheriv(
    ALGORITMO,
    obterChave(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));

  const decifrado = Buffer.concat([
    decipher.update(Buffer.from(dadosHex, 'hex')),
    decipher.final(),
  ]);

  return decifrado.toString('utf8');
}
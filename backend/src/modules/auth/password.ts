import argon2 from 'argon2';

export const hashPassword = (plain: string) => argon2.hash(plain, { type: argon2.argon2id });

export const verifyPassword = (hash: string, plain: string) => argon2.verify(hash, plain);

// Hash fictício para igualar o tempo de resposta quando o e-mail não existe.
let dummy: Promise<string> | undefined;
export async function verifyAgainstDummy(plain: string): Promise<void> {
  dummy ??= hashPassword('senha-fantasma-nunca-usada');
  await argon2.verify(await dummy, plain).catch(() => false);
}

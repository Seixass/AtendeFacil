import { z } from 'zod';

export interface Cursor {
  date: Date;
  id: string;
}

/** Cursor opaco (data + id) para paginação estável mesmo com datas iguais. */
export const encodeCursor = (date: Date, id: string) =>
  Buffer.from(`${date.toISOString()}|${id}`).toString('base64url');

export const cursorSchema = z
  .string()
  .max(200)
  .transform((value, ctx): Cursor => {
    const [iso, id] = Buffer.from(value, 'base64url').toString('utf8').split('|');
    const date = new Date(iso ?? '');
    if (!iso || !id || Number.isNaN(date.getTime()) || !z.string().uuid().safeParse(id).success) {
      ctx.addIssue({ code: 'custom', message: 'Cursor inválido' });
      return z.NEVER;
    }
    return { date, id };
  });

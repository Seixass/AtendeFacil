import type { Role } from '../generated/prisma/client';

export interface AuthContext {
  userId: string;
  tenantId: string;
  role: Role;
}

declare global {
  namespace Express {
    interface Request {
      /** Preenchido pelo middleware `authenticate`. O tenant vem SEMPRE daqui. */
      auth?: AuthContext;
    }
  }
}

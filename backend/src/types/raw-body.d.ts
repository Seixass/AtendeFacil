declare global {
  namespace Express {
    interface Request {
      /** Corpo bruto da requisição (necessário para validar a assinatura do webhook). */
      rawBody?: Buffer;
    }
  }
}
export {};

/** An error the user can act on. Fastify sends its status code and message to the client. */
export class UserError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

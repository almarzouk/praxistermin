import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ProblemBody } from './problem.js';

const PG_EXCLUSION_VIOLATION = '23P01';
const PG_UNIQUE_VIOLATION = '23505';

/** Single place that turns every error into application/problem+json. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('Error');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const req = host.switchToHttp().getRequest<Request>();
    const body = this.toProblem(exception);
    if (body.status >= 500) this.log.error(`${req.method} ${req.url}`, exception instanceof Error ? exception.stack : String(exception));
    res.status(body.status).type('application/problem+json').json({ ...body, instance: req.originalUrl });
  }

  private toProblem(e: unknown): ProblemBody {
    const pgCode = (e as { code?: string; cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code;
    if (pgCode === PG_EXCLUSION_VIOLATION) {
      return { type: 'about:blank', title: 'slot_taken', status: 409, code: 'slot_taken', detail: 'Der Zeitraum ist bereits belegt.' };
    }
    if (pgCode === PG_UNIQUE_VIOLATION) {
      return { type: 'about:blank', title: 'duplicate', status: 409, code: 'duplicate', detail: 'Eintrag existiert bereits.' };
    }
    if (e instanceof HttpException) {
      const status = e.getStatus();
      const r = e.getResponse();
      if (typeof r === 'object' && r && 'code' in r) return r as ProblemBody;
      const message = typeof r === 'object' && r && 'message' in r ? (r as { message: unknown }).message : e.message;
      if (status === HttpStatus.BAD_REQUEST && Array.isArray(message)) {
        return { type: 'about:blank', title: 'validation_failed', status, code: 'validation_failed', detail: message.join('; '), errors: { _: message as string[] } };
      }
      const code = status === 401 ? 'unauthorized' : status === 403 ? 'forbidden' : status === 404 ? 'not_found' : status === 429 ? 'too_many_requests' : 'error';
      return { type: 'about:blank', title: code, status, code, detail: String(message) };
    }
    return { type: 'about:blank', title: 'internal_error', status: 500, code: 'internal_error', detail: 'Interner Fehler' };
  }
}

import { HttpStatus, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env.js';
import { Problem } from '../http/problem.js';

/**
 * CSRF defence in depth on top of SameSite=Lax cookies: a state-changing request
 * that carries an Origin header must come from our own web origin.
 */
@Injectable()
export class OriginCheckMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    const origin = req.headers.origin;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && origin !== env().appOrigin) {
      throw new Problem(HttpStatus.FORBIDDEN, 'bad_origin', 'Ungültiger Ursprung der Anfrage.');
    }
    next();
  }
}

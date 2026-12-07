import { HttpException, HttpStatus } from '@nestjs/common';

/** RFC 9457 Problem Details. `code` is a stable machine-readable key the frontend translates. */
export interface ProblemBody {
  type: string;
  title: string;
  status: number;
  detail?: string;
  code: string;
  errors?: Record<string, string[]>;
}

export class Problem extends HttpException {
  constructor(status: HttpStatus, code: string, detail?: string, errors?: Record<string, string[]>) {
    super(
      { type: `https://praxistermin.example/problems/${code}`, title: code, status, detail, code, errors } satisfies ProblemBody,
      status,
    );
  }
}

export const notFound = (what = 'resource') => new Problem(HttpStatus.NOT_FOUND, 'not_found', `${what} not found`);
export const forbidden = (detail = 'Keine Berechtigung') => new Problem(HttpStatus.FORBIDDEN, 'forbidden', detail);
export const conflict = (code: string, detail: string) => new Problem(HttpStatus.CONFLICT, code, detail);
export const unprocessable = (code: string, detail: string) => new Problem(HttpStatus.UNPROCESSABLE_ENTITY, code, detail);

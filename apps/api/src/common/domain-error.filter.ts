import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { PaymentPlanError } from '../offers/domain/payment-plan';
import { OfferTransitionError } from '../offers/domain/offer-state';

/** Maps pure-domain errors to HTTP responses so the domain layer stays framework free. */
@Catch(PaymentPlanError, OfferTransitionError)
export class DomainErrorFilter implements ExceptionFilter {
  catch(exception: Error, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const status = exception instanceof OfferTransitionError ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST;
    res.status(status).json({ statusCode: status, message: exception.message, error: exception.name });
  }
}

import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY, ROLES_KEY } from './auth.decorators';
import { AuthGuard } from './auth.guard';

function context(headers: Record<string, string> = {}) {
  const request: { headers: Record<string, string>; user?: unknown } = { headers };
  const ctx = {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { ctx, request };
}

describe('AuthGuard', () => {
  const jwt = new JwtService({ secret: 'unit-test-secret-1234567890' });
  let metadata: Record<string, unknown>;
  const reflector = { getAllAndOverride: (key: string) => metadata[key] } as unknown as Reflector;
  const guard = new AuthGuard(jwt, reflector);

  beforeEach(() => {
    metadata = {};
  });

  it('lets public routes through without a token', async () => {
    metadata[IS_PUBLIC_KEY] = true;
    await expect(guard.canActivate(context().ctx)).resolves.toBe(true);
  });

  it('rejects requests without a bearer token', async () => {
    await expect(guard.canActivate(context().ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(guard.canActivate(context({ authorization: 'Basic abc' }).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token signed with another secret', async () => {
    const forged = await new JwtService({ secret: 'another-secret-0987654321' }).signAsync({ sub: '1', username: 'x', role: 'admin' });
    await expect(guard.canActivate(context({ authorization: `Bearer ${forged}` }).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an expired token', async () => {
    const expired = await jwt.signAsync({ sub: '1', username: 'x', role: 'admin' }, { expiresIn: -10 });
    await expect(guard.canActivate(context({ authorization: `Bearer ${expired}` }).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('attaches the user to the request for a valid token', async () => {
    const token = await jwt.signAsync({ sub: 'u1', username: 'ana', role: 'advisor' });
    const { ctx, request } = context({ authorization: `Bearer ${token}` });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.user).toEqual({ id: 'u1', username: 'ana', role: 'advisor' });
  });

  it('enforces @Roles()', async () => {
    metadata[ROLES_KEY] = ['admin'];
    const advisor = await jwt.signAsync({ sub: 'u1', username: 'ana', role: 'advisor' });
    const admin = await jwt.signAsync({ sub: 'u2', username: 'root', role: 'admin' });
    await expect(guard.canActivate(context({ authorization: `Bearer ${advisor}` }).ctx)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(guard.canActivate(context({ authorization: `Bearer ${admin}` }).ctx)).resolves.toBe(true);
  });
});

import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Guard that runs before protected controller handlers, invoking Passport's
// 'jwt' strategy (JwtStrategy) to verify the Bearer token.
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}

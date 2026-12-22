import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';

// Controllers handle incoming HTTP requests and delegate business logic to services.
@Controller('auth')
export class AuthController {
  // NestJS injects AuthService automatically via constructor Dependency Injection.
  constructor(private readonly authService: AuthService) {}

  // POST /api/auth/login — @Body() is validated against LoginDto by the global ValidationPipe.
  @Post('login')
  login(
    @Body() dto: LoginDto,
  ): Promise<{ accessToken: string; username: string }> {
    return this.authService.login(dto);
  }
}

import {
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import {
  AdminUserDocument,
  AdminUserSchemaClass,
} from './schemas/admin-user.schema';
import { LoginDto } from './dto/login.dto';

const SALT_ROUNDS = 10;

// @Injectable() marks this class as a NestJS provider managed by the DI container.
// OnModuleInit runs once on startup after this module's dependencies are ready.
@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    // @InjectModel injects the Mongoose Model registered in AuthModule.
    @InjectModel(AdminUserSchemaClass.name)
    private readonly adminUserModel: Model<AdminUserDocument>,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  /** Seeds a default admin account on first run if none exists yet. */
  async onModuleInit(): Promise<void> {
    const count = await this.adminUserModel.countDocuments().exec();
    if (count > 0) return;

    const username = this.config.get<string>('ADMIN_USERNAME', 'admin');
    const password = this.config.get<string>(
      'ADMIN_DEFAULT_PASSWORD',
      'CrkAdmin@2026',
    );
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    await this.adminUserModel.create({ username, passwordHash });
    this.logger.log(
      `Seeded default admin user "${username}" - sign in and consider changing the password.`,
    );
  }

  async login(
    dto: LoginDto,
  ): Promise<{ accessToken: string; username: string }> {
    const user = await this.adminUserModel
      .findOne({ username: dto.username })
      .exec();
    if (!user) {
      throw new UnauthorizedException('Invalid username or password.');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid username or password.');
    }

    const accessToken = await this.jwtService.signAsync({ sub: user.username });
    return { accessToken, username: user.username };
  }
}

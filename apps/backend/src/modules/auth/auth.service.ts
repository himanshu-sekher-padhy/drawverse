import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import * as bcrypt from "bcrypt";
import { AuthProvider } from "@drawverse/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { UsersService } from "../users/users.service";

export interface JwtPayload {
  sub: string;
  username: string;
  isGuest: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async guestLogin(username: string) {
    const trimmed = username.trim();
    const guestTag = `guest_${Date.now().toString(36)}`;
    const user = await this.prisma.user.create({
      data: {
        username: trimmed,
        provider: AuthProvider.GUEST,
        email: `${guestTag}@guest.drawverse.local`,
      },
    });
    return this.buildAuthResponse(user);
  }

  async register(username: string, email: string, password: string) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException("Email already registered");
    }
    const hash = await bcrypt.hash(password, 10);
    const user = await this.prisma.user.create({
      data: {
        username: username.trim(),
        email: email.toLowerCase(),
        password: hash,
        provider: AuthProvider.EMAIL,
      },
    });
    return this.buildAuthResponse(user);
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
    if (!user?.password) {
      throw new UnauthorizedException("Invalid credentials");
    }
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      throw new UnauthorizedException("Invalid credentials");
    }
    return this.buildAuthResponse(user);
  }

  async refresh(refreshToken: string) {
    try {
      const payload = this.jwtService.verify<JwtPayload>(refreshToken, {
        secret: this.config.get<string>("JWT_REFRESH_SECRET"),
      });
      const user = await this.usersService.findById(payload.sub);
      if (!user) {
        throw new UnauthorizedException("User not found");
      }
      return this.buildAuthResponse(user);
    } catch {
      throw new UnauthorizedException("Invalid refresh token");
    }
  }

  async validateUser(payload: JwtPayload) {
    return this.usersService.findById(payload.sub);
  }

  private buildAuthResponse(user: {
    id: string;
    username: string;
    email: string | null;
    avatar: string | null;
    xp: number;
    level: number;
    provider: string;
  }) {
    const isGuest = user.provider === AuthProvider.GUEST;
    const tokens = this.issueTokens({
      sub: user.id,
      username: user.username,
      isGuest,
    });
    return {
      user: {
        id: user.id,
        username: user.username,
        email: isGuest ? null : user.email,
        avatar: user.avatar,
        xp: user.xp,
        level: user.level,
        isGuest,
      },
      ...tokens,
    };
  }

  issueTokens(payload: JwtPayload): AuthTokens {
    const accessToken = this.jwtService.sign(payload, {
      secret: this.config.get<string>("JWT_SECRET"),
      expiresIn: this.config.get<string>("JWT_EXPIRES_IN") ?? "7d",
    });
    const refreshToken = this.jwtService.sign(payload, {
      secret: this.config.get<string>("JWT_REFRESH_SECRET"),
      expiresIn: this.config.get<string>("JWT_REFRESH_EXPIRES_IN") ?? "30d",
    });
    return { accessToken, refreshToken };
  }
}

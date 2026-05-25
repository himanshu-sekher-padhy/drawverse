import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        email: true,
        avatar: true,
        xp: true,
        level: true,
        wins: true,
        matches: true,
        accuracy: true,
        provider: true,
        createdAt: true,
      },
    });
  }

  async getProfile(id: string) {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return {
      ...user,
      isGuest: user.provider === "GUEST",
      email: user.provider === "GUEST" ? null : user.email,
    };
  }
}

import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AuthModule } from "./modules/auth/auth.module";
import { UsersModule } from "./modules/users/users.module";
import { RoomsModule } from "./modules/rooms/rooms.module";
import { DrawingModule } from "./modules/drawing/drawing.module";
import { GameEngineModule } from "./modules/game-engine/game-engine.module";
import { ChatModule } from "./modules/chat/chat.module";
import { WordsModule } from "./modules/words/words.module";
import { PrismaModule } from "./prisma/prisma.module";
import { GameGateway } from "./gateway/game.gateway";
import { HealthController } from "./health.controller";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    UsersModule,
    RoomsModule,
    DrawingModule,
    GameEngineModule,
    ChatModule,
    WordsModule,
  ],
  controllers: [HealthController],
  providers: [GameGateway],
})
export class AppModule {}

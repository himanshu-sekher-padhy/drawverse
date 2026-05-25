import { Module } from "@nestjs/common";
import { RoomsService } from "./rooms.service";
import { RoomsController } from "./rooms.controller";
import { SocketSessionService } from "./socket-session.service";

@Module({
  controllers: [RoomsController],
  providers: [RoomsService, SocketSessionService],
  exports: [RoomsService, SocketSessionService],
})
export class RoomsModule {}

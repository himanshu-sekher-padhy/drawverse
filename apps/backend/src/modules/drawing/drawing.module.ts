import { Module } from "@nestjs/common";
import { DrawingService } from "./drawing.service";
import { RoomsModule } from "../rooms/rooms.module";

@Module({
  imports: [RoomsModule],
  providers: [DrawingService],
  exports: [DrawingService],
})
export class DrawingModule {}

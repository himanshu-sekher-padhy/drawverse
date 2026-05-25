import { Module, forwardRef } from "@nestjs/common";
import { GameEngineService } from "./game-engine.service";
import { RoomsModule } from "../rooms/rooms.module";
import { WordsModule } from "../words/words.module";
import { DrawingModule } from "../drawing/drawing.module";

@Module({
  imports: [RoomsModule, WordsModule, DrawingModule],
  providers: [GameEngineService],
  exports: [GameEngineService],
})
export class GameEngineModule {}

import { Controller, Get, Param, UseGuards } from "@nestjs/common";
import { RoomsService } from "./rooms.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

@Controller("rooms")
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Get("public")
  listPublic() {
    return { rooms: this.roomsService.listPublicRooms() };
  }

  @Get(":code")
  getByCode(@Param("code") code: string) {
    return this.roomsService.getRoomByCode(code.toUpperCase());
  }
}

import { IsString, Length, Matches } from "class-validator";

export class GuestAuthDto {
  @IsString()
  @Length(2, 20)
  @Matches(/^[a-zA-Z0-9_\-\s]+$/, {
    message: "Username can only contain letters, numbers, spaces, _ and -",
  })
  username!: string;
}

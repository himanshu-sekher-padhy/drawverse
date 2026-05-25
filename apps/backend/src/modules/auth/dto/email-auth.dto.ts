import { IsEmail, IsString, Length, MinLength } from "class-validator";

export class RegisterDto {
  @IsString()
  @Length(2, 20)
  username!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;
}

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  password!: string;
}

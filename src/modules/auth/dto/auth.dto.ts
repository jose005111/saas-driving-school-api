import { IsEmail, IsString, Matches, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail() email!: string;
  @IsString() senha!: string;
}
export class AlterarSenhaDto {
  @IsString() senhaAtual!: string;
  @IsString()
  @MinLength(8)
  @Matches(/[A-Z]/, { message: 'A senha precisa de uma letra maiúscula' })
  @Matches(/[^A-Za-z0-9]/, {
    message: 'A senha precisa de um caractere especial',
  })
  novaSenha!: string;
}

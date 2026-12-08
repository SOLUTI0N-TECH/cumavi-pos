import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { normalizeEmail } from '../../common/text/text';
import { DeviceDto } from '../../users/dtos/device.dto';

const toEmail = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? normalizeEmail(value) : value;

export class RegisterDto {
  @ApiProperty({ example: 'Ana Quispe', description: 'Nombre y apellido' })
  @IsString()
  @Length(2, 120)
  displayName: string;

  /** El formato lo valida el servicio para responder `invalidEmail`. */
  @ApiProperty({ example: 'ana@illimani.bo' })
  @Transform(toEmail)
  @IsString()
  @MaxLength(255)
  email: string;

  @ApiProperty({ description: '8–128 caracteres, con letras y números' })
  @IsString()
  @MaxLength(128)
  password: string;

  @ApiPropertyOptional({
    example: '76543210',
    description: 'Celular de contacto',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ type: DeviceDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceDto)
  device?: DeviceDto;
}

export class LoginDto {
  @ApiProperty({ example: 'duena@illimani.test' })
  @Transform(toEmail)
  @IsString()
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'Demo1234' })
  @IsString()
  @MaxLength(128)
  password: string;

  @ApiPropertyOptional({ type: DeviceDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceDto)
  device?: DeviceDto;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MaxLength(128)
  currentPassword: string;

  @ApiProperty({ description: '8–128 caracteres, con letras y números' })
  @IsString()
  @MaxLength(128)
  newPassword: string;
}

export class RefreshDto {
  @ApiProperty()
  @IsString()
  @Length(20, 200)
  refreshToken: string;
}

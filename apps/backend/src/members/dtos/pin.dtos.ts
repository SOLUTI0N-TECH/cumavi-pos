import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { DeviceDto } from '../../users/dtos/device.dto';

export class SetPinDto {
  @ApiProperty({ example: '2580', description: '4 a 6 dígitos' })
  @IsString()
  @MaxLength(6)
  pin: string;

  @ApiProperty({ description: 'Contraseña actual de la cuenta' })
  @IsString()
  @MaxLength(128)
  currentPassword: string;
}

export class PinSwitchDto {
  @ApiProperty({
    description: 'Membresía (del mismo negocio) a la que se cambia',
  })
  @IsUUID()
  membershipId: string;

  @ApiProperty({ example: '2580' })
  @IsString()
  @MaxLength(6)
  pin: string;

  @ApiPropertyOptional({ type: DeviceDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceDto)
  device?: DeviceDto;
}

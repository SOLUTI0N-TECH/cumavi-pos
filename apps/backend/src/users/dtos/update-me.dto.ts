import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateIf,
} from 'class-validator';

export class UpdateMeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 120)
  displayName?: string;

  @ApiPropertyOptional({ nullable: true, description: 'null quita el avatar' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  avatarFileId?: string | null;
}

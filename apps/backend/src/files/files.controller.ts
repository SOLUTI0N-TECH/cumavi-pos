import { Controller, Post, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { FastifyRequest } from 'fastify';
import { FastifyMultipartInterceptor } from '../common/interceptors/fastify-multipart.interceptor';
import { CurrentUser } from '../common/tenancy/tenancy.decorators';
import type { AuthUser } from '../common/tenancy/tenant-context';
import {
  BufferedFile,
  FileDto,
  FilesService,
  MAX_IMAGE_BYTES,
} from './files.service';

const USER_PURPOSES = ['logo', 'banner', 'avatar'] as const;

class UploadQueryDto {
  @IsIn(USER_PURPOSES)
  purpose: (typeof USER_PURPOSES)[number];
}

/**
 * Subida de imágenes que todavía no pertenecen a un negocio (logo durante el
 * registro, avatar). Las fotos de productos tienen su propio endpoint (B2).
 */
@ApiTags('files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FastifyMultipartInterceptor({ fileSize: MAX_IMAGE_BYTES }))
  async upload(
    @CurrentUser() user: AuthUser,
    @Query() query: UploadQueryDto,
    @Req() request: FastifyRequest & { incomingFile?: BufferedFile },
  ): Promise<FileDto> {
    const file = await this.files.uploadImage({
      file: request.incomingFile,
      ownerUserId: user.id,
      purpose: query.purpose,
    });
    return this.files.toDto(file);
  }
}

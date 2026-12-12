import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StoredFile } from './entities/stored-file.entity';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import { LocalStorageProvider } from './storage/local-storage.provider';
import { STORAGE_PROVIDER } from './storage/storage-provider';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([StoredFile])],
  controllers: [FilesController],
  providers: [
    FilesService,
    // STORAGE_DRIVER=local por ahora; R2/S3 se agrega aquí.
    { provide: STORAGE_PROVIDER, useClass: LocalStorageProvider },
  ],
  exports: [FilesService],
})
export class FilesModule {}

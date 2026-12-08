import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserDevice } from '../users/entities/user-device.entity';
import { Notification } from './entities/notification.entity';
import { NotificationListeners } from './notification.listeners';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PushService } from './push.service';

/** Notificaciones: bandeja, socket y push FCM (B7). */
@Module({
  imports: [TypeOrmModule.forFeature([Notification, UserDevice])],
  controllers: [NotificationsController],
  providers: [NotificationsService, PushService, NotificationListeners],
  exports: [NotificationsService],
})
export class NotificationsModule {}

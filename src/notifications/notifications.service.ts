import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { isEmail } from 'class-validator';
import { Repository } from 'typeorm';
import { MailService } from '../mail/mail.service.js';
import type { OutgoingEmail } from '../mail/mail-provider.js';
import { ShipmentEvent } from '../shipments/entities/shipment-event.entity.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import { EmailLog, EmailLogStatus, EmailLogType } from './entities/email-log.entity.js';
import type { ListEmailLogsQueryDto } from './dto/list-email-logs-query.dto.js';
import type { ShipmentNotificationEvent } from './shipment-notification-event.js';

const MAX_ATTEMPTS = 3;

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(EmailLog)
    private readonly emailLogs: Repository<EmailLog>,
    @InjectRepository(ShipmentEvent)
    private readonly shipmentEvents: Repository<ShipmentEvent>,
    private readonly mailService: MailService,
  ) {}

  @OnEvent('shipment.created')
  onShipmentCreated(event: ShipmentNotificationEvent): void {
    this.dispatch(event, EmailLogType.SHIPMENT_CREATED);
  }

  @OnEvent('shipment.status_changed')
  onShipmentStatusChanged(event: ShipmentNotificationEvent): void {
    this.dispatch(event, EmailLogType.STATUS_CHANGED);
  }

  async findAll(query: ListEmailLogsQueryDto) {
    const queryBuilder = this.emailLogs.createQueryBuilder('emailLog');
    if (query.shipmentId !== undefined) {
      queryBuilder.andWhere('emailLog.shipmentId = :shipmentId', {
        shipmentId: query.shipmentId,
      });
    }
    if (query.status) {
      queryBuilder.andWhere('emailLog.status = :status', {
        status: query.status,
      });
    }

    const [data, total] = await queryBuilder
      .orderBy('emailLog.createdAt', 'DESC')
      .addOrderBy('emailLog.id', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return {
      data,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  async resend(id: number): Promise<EmailLog> {
    const existing = await this.emailLogs.findOne({
      where: { id },
      relations: { shipment: true },
    });
    if (!existing) {
      throw new NotFoundException('Email log not found');
    }
    if (existing.status !== EmailLogStatus.FAILED) {
      throw new ConflictException('Only failed email logs can be resent');
    }

    const event = await this.shipmentEvents.findOne({
      where: { shipmentId: existing.shipmentId },
      order: { createdAt: 'DESC', id: 'DESC' },
    });
    if (!event) {
      throw new NotFoundException('Shipment status event not found');
    }

    const retry = await this.emailLogs.save(
      this.emailLogs.create({
        shipmentId: existing.shipmentId,
        type: existing.type,
        toAddress: existing.toAddress,
        subject: existing.subject,
        status: EmailLogStatus.QUEUED,
        error: null,
        attempts: 0,
        sentAt: null,
      }),
    );
    const notification = {
      shipment: existing.shipment,
      event,
      notifyCustomer: true,
    };
    void this.deliver(retry, notification).catch((error: unknown) => {
      this.logProcessingError(error);
    });

    return retry;
  }

  private dispatch(
    notification: ShipmentNotificationEvent,
    type: EmailLogType,
  ): void {
    if (!notification.notifyCustomer) {
      return;
    }
    const recipients = [
      notification.shipment.receiverEmail,
      notification.shipment.shipperEmail,
    ]
      .filter(
        (email): email is string =>
          typeof email === 'string' && email.trim().length > 0,
      )
      .map((email) => email.trim())
      .filter((email) => isEmail(email))
      .filter(
        (email, index, addresses) =>
          addresses.findIndex(
            (address) => address.toLowerCase() === email.toLowerCase(),
          ) === index,
      );

    for (const toAddress of recipients) {
      void this.queueAndDeliver(notification, type, toAddress).catch(
        (error: unknown) => this.logProcessingError(error),
      );
    }
  }

  private async queueAndDeliver(
    notification: ShipmentNotificationEvent,
    type: EmailLogType,
    toAddress: string,
  ): Promise<void> {
    const log = await this.emailLogs.save(
      this.emailLogs.create({
        shipmentId: notification.shipment.id,
        type,
        toAddress,
        subject: this.fallbackSubject(notification, type),
        status: EmailLogStatus.QUEUED,
        error: null,
        attempts: 0,
        sentAt: null,
      }),
    );
    await this.deliver(log, notification);
  }

  private async deliver(
    log: EmailLog,
    notification: ShipmentNotificationEvent,
  ): Promise<void> {
    let email: OutgoingEmail;
    try {
      email = this.mailService.createShipmentNotification(
        log.toAddress,
        notification.shipment,
        notification.event,
      );
      log.subject = email.subject;
      await this.emailLogs.save(log);
    } catch (error) {
      log.status = EmailLogStatus.FAILED;
      log.error = 'Could not build the shipment notification email';
      await this.emailLogs.save(log);
      this.logProcessingError(error);
      return;
    }

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      try {
        await this.mailService.send(email);
        log.status = EmailLogStatus.SENT;
        log.error = null;
        log.attempts = attempt;
        log.sentAt = new Date();
        await this.emailLogs.save(log);
        return;
      } catch (error) {
        log.attempts = attempt;
        log.error = this.safeError(error);
        log.status =
          attempt === MAX_ATTEMPTS
            ? EmailLogStatus.FAILED
            : EmailLogStatus.QUEUED;
        await this.emailLogs.save(log);
        if (attempt < MAX_ATTEMPTS) {
          await wait(1000 * 2 ** (attempt - 1));
        }
      }
    }
  }

  private fallbackSubject(
    notification: ShipmentNotificationEvent,
    type: EmailLogType,
  ): string {
    const label =
      type === EmailLogType.SHIPMENT_CREATED
        ? 'Shipment created'
        : 'Shipment status update';
    return `${label}: ${notification.shipment.trackingNumber}`;
  }

  private safeError(error: unknown): string {
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    return `${errorName}: email delivery failed`;
  }

  private logProcessingError(error: unknown): void {
    this.logger.error(this.safeError(error));
  }
}

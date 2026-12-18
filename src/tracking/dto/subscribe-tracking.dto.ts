import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SubscribeTrackingDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  trackingNumber!: string;
}

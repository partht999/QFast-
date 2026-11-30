import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { DiscountKind, ServiceType } from '@prisma/client';

export class PosLineDto {
  @ApiProperty() @IsString() @IsNotEmpty() menuItemId: string;
  @ApiProperty({ example: 1 }) @IsInt() @Min(1) @Max(50) quantity: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() variantId?: string;
  @ApiProperty({ required: false, type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) addonIds?: string[];
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(200) specialNote?: string;
}

export class PosCreateOrderDto {
  @ApiProperty({ enum: ServiceType }) @IsEnum(ServiceType) serviceType: ServiceType;
  @ApiProperty({ required: false }) @IsOptional() @IsString() tableId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(80) customerName?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(20) customerPhone?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(1) @Max(100) guestCount?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(300) deliveryAddress?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(300) specialInstructions?: string;
  @ApiProperty({ required: false, description: 'Client-generated key. Replays return the original order.' })
  @IsOptional() @IsString() @MaxLength(80) idempotencyKey?: string;
  @ApiProperty({ type: [PosLineDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => PosLineDto)
  items: PosLineDto[];
}

export class PosAddItemsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => PosLineDto) items: PosLineDto[];
  @IsOptional() @IsString() @MaxLength(80) idempotencyKey?: string;
}

export class ReasonDto {
  @ApiProperty({ example: 'Guest changed their mind' }) @IsString() @IsNotEmpty() @MaxLength(200) reason: string;
}

export class DiscountDto {
  @ApiProperty({ enum: DiscountKind, required: false, description: 'Omit kind to remove the discount' })
  @IsOptional() @IsEnum(DiscountKind) kind?: DiscountKind;
  @ApiProperty({ required: false, example: 10 }) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) value?: number;
  @ApiProperty({ example: 'Regular guest' }) @IsString() @IsNotEmpty() @MaxLength(200) reason: string;
}

export class PaymentDto {
  @ApiProperty({ enum: ['CASH', 'CARD_AT_COUNTER', 'UPI_AT_COUNTER'] })
  @IsIn(['CASH', 'CARD_AT_COUNTER', 'UPI_AT_COUNTER'])
  method: 'CASH' | 'CARD_AT_COUNTER' | 'UPI_AT_COUNTER';
  @ApiProperty({ example: 500, description: 'Amount handed over. Cash may exceed the amount due; change is returned.' })
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(10000000) amount: number;
  @ApiProperty({ description: 'Client-generated key. A retried request does not record a second payment.' })
  @IsString() @IsNotEmpty() @MaxLength(80) idempotencyKey: string;
  @ApiProperty({ required: false, description: 'Card slip or UPI reference' }) @IsOptional() @IsString() @MaxLength(80) reference?: string;
}

export class RefundDto {
  @IsString() @IsNotEmpty() paymentId: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount: number;
  @IsString() @IsNotEmpty() @MaxLength(200) reason: string;
  @IsString() @IsNotEmpty() @MaxLength(80) idempotencyKey: string;
}

export class MoveTableDto {
  @IsString() @IsNotEmpty() tableId: string;
}

export class OrderListQuery {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsEnum(ServiceType) serviceType?: ServiceType;
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  @IsOptional() @IsString() @MaxLength(60) q?: string;
  @IsOptional() @IsString() cursor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
}

import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { StockMovementType } from '@prisma/client';

export const STOCK_UNITS = ['g', 'kg', 'ml', 'l', 'pcs', 'pack', 'box', 'dozen'] as const;

export class CreateInventoryItemDto {
  @ApiProperty({ example: 'Paneer' }) @IsString() @IsNotEmpty() @MaxLength(120) name: string;
  @ApiProperty({ enum: STOCK_UNITS, example: 'g' }) @IsIn(STOCK_UNITS as unknown as string[]) unit: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(60) sku?: string;
  @ApiProperty({ required: false, example: 'Dairy' }) @IsOptional() @IsString() @MaxLength(60) category?: string;
  @ApiProperty({ required: false, example: 2000 }) @IsOptional() @IsNumber() @Min(0) reorderLevel?: number;
  @ApiProperty({ required: false, example: 0.42, description: 'Cost per base unit' }) @IsOptional() @IsNumber() @Min(0) costPerUnit?: number;
  @ApiProperty({ required: false, example: 5000 }) @IsOptional() @IsNumber() openingStock?: number;
}

export class UpdateInventoryItemDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) name?: string;
  @IsOptional() @IsIn(STOCK_UNITS as unknown as string[]) unit?: string;
  @IsOptional() @IsString() @MaxLength(60) sku?: string | null;
  @IsOptional() @IsString() @MaxLength(60) category?: string | null;
  @IsOptional() @IsNumber() @Min(0) reorderLevel?: number | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class AdjustStockDto {
  @ApiProperty({ enum: ['ADJUSTMENT', 'WASTAGE'] })
  @IsEnum(StockMovementType)
  @IsIn(['ADJUSTMENT', 'WASTAGE'])
  type: StockMovementType;

  @ApiProperty({ required: false, description: 'Signed change for ADJUSTMENT; amount lost for WASTAGE' })
  @IsOptional() @IsNumber() quantity?: number;

  @ApiProperty({ required: false, description: 'Physical count. The difference from the system balance is posted.' })
  @IsOptional() @IsNumber() @Min(0) countedQuantity?: number;

  @ApiProperty({ example: 'Spoiled in cold room' }) @IsString() @IsNotEmpty() @MaxLength(200) reason: string;
  @IsOptional() @IsString() @MaxLength(80) idempotencyKey?: string;
}

export class RecipeLineDto {
  @IsString() @IsNotEmpty() inventoryItemId: string;
  @IsNumber() @Min(0.001) quantity: number;
}

export class SetRecipeDto {
  @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => RecipeLineDto) lines: RecipeLineDto[];
}

export class SupplierDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(15) gstin?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class PurchaseOrderLineDto {
  @IsString() @IsNotEmpty() inventoryItemId: string;
  @IsNumber() @Min(0.001) quantity: number;
  @IsNumber() @Min(0) unitCost: number;
}

export class CreatePurchaseOrderDto {
  @IsOptional() @IsString() supplierId?: string;
  @IsOptional() @IsString() @MaxLength(60) reference?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsBoolean() markOrdered?: boolean;
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => PurchaseOrderLineDto) lines: PurchaseOrderLineDto[];
}

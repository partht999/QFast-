import { BadRequestException, Body, Controller, Get, Module, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PurchaseOrderStatus, StockMovementType } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { InventoryService } from './inventory.service';
import {
  AdjustStockDto,
  CreateInventoryItemDto,
  CreatePurchaseOrderDto,
  SetRecipeDto,
  SupplierDto,
  UpdateInventoryItemDto,
} from './inventory.dto';

function parseDate(value: string | undefined, fallback: Date) {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new BadRequestException('Invalid date');
  return date;
}

@ApiTags('inventory')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('inventory')
export class InventoryController {
  constructor(private inventory: InventoryService) {}

  @Get(':businessId/items')
  @ApiOperation({ summary: 'Stock items with balances, value and low-stock flags' })
  list(@Param('businessId') businessId: string, @Req() req: any, @Query('q') q?: string, @Query('low') low?: string, @Query('all') all?: string) {
    return this.inventory.listItems(businessId, req.user.sub, { q, low: low === 'true', includeInactive: all === 'true' });
  }

  @Get(':businessId/summary')
  summary(@Param('businessId') businessId: string, @Req() req: any) {
    return this.inventory.summary(businessId, req.user.sub);
  }

  @Post(':businessId/items')
  create(@Param('businessId') businessId: string, @Req() req: any, @Body() dto: CreateInventoryItemDto) {
    return this.inventory.createItem(businessId, req.user.sub, dto);
  }

  @Patch('items/:itemId')
  update(@Param('itemId') itemId: string, @Req() req: any, @Body() dto: UpdateInventoryItemDto) {
    return this.inventory.updateItem(itemId, req.user.sub, dto);
  }

  @Post('items/:itemId/adjust')
  @ApiOperation({ summary: 'Adjustment, wastage or physical count. Always writes a ledger row.' })
  adjust(@Param('itemId') itemId: string, @Req() req: any, @Body() dto: AdjustStockDto) {
    return this.inventory.adjust(itemId, req.user.sub, dto);
  }

  @Get(':businessId/movements')
  movements(
    @Param('businessId') businessId: string,
    @Req() req: any,
    @Query('itemId') itemId?: string,
    @Query('type') type?: StockMovementType,
    @Query('cursor') cursor?: string,
    @Query('take') take?: string,
  ) {
    return this.inventory.movements(businessId, req.user.sub, { itemId, type, cursor, take: Number(take) || undefined });
  }

  @Get(':businessId/usage')
  @ApiOperation({ summary: 'Consumption, wastage and purchases per item for a period' })
  usage(@Param('businessId') businessId: string, @Req() req: any, @Query('from') from?: string, @Query('to') to?: string) {
    const end = parseDate(to, new Date());
    const start = parseDate(from, new Date(end.getTime() - 7 * 24 * 3600 * 1000));
    return this.inventory.usageReport(businessId, req.user.sub, start, end);
  }

  @Get('recipes/:menuItemId')
  recipe(@Param('menuItemId') menuItemId: string, @Req() req: any) {
    return this.inventory.getRecipe(menuItemId, req.user.sub);
  }

  @Put('recipes/:menuItemId')
  setRecipe(@Param('menuItemId') menuItemId: string, @Req() req: any, @Body() dto: SetRecipeDto) {
    return this.inventory.setRecipe(menuItemId, req.user.sub, dto);
  }

  @Get(':businessId/suppliers')
  suppliers(@Param('businessId') businessId: string, @Req() req: any) {
    return this.inventory.listSuppliers(businessId, req.user.sub);
  }

  @Post(':businessId/suppliers')
  createSupplier(@Param('businessId') businessId: string, @Req() req: any, @Body() dto: SupplierDto) {
    return this.inventory.createSupplier(businessId, req.user.sub, dto);
  }

  @Patch('suppliers/:supplierId')
  updateSupplier(@Param('supplierId') supplierId: string, @Req() req: any, @Body() dto: SupplierDto) {
    return this.inventory.updateSupplier(supplierId, req.user.sub, dto);
  }

  @Get(':businessId/purchase-orders')
  purchaseOrders(@Param('businessId') businessId: string, @Req() req: any, @Query('status') status?: PurchaseOrderStatus) {
    return this.inventory.listPurchaseOrders(businessId, req.user.sub, status);
  }

  @Post(':businessId/purchase-orders')
  createPurchaseOrder(@Param('businessId') businessId: string, @Req() req: any, @Body() dto: CreatePurchaseOrderDto) {
    return this.inventory.createPurchaseOrder(businessId, req.user.sub, dto);
  }

  @Post('purchase-orders/:id/receive')
  @ApiOperation({ summary: 'Receive goods: posts stock and updates weighted-average cost' })
  receive(@Param('id') id: string, @Req() req: any) {
    return this.inventory.receivePurchaseOrder(id, req.user.sub);
  }

  @Post('purchase-orders/:id/ordered')
  markOrdered(@Param('id') id: string, @Req() req: any) {
    return this.inventory.setPurchaseOrderStatus(id, req.user.sub, 'ORDERED');
  }

  @Post('purchase-orders/:id/cancel')
  cancel(@Param('id') id: string, @Req() req: any) {
    return this.inventory.setPurchaseOrderStatus(id, req.user.sub, 'CANCELLED');
  }
}

@Module({
  controllers: [InventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}

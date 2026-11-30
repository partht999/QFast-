import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PosService } from './pos.service';
import { DiscountDto, MoveTableDto, OrderListQuery, PaymentDto, PosAddItemsDto, PosCreateOrderDto, ReasonDto, RefundDto } from './pos.dto';

@ApiTags('pos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('pos')
export class PosController {
  constructor(private pos: PosService) {}

  @Post(':businessId/orders')
  @ApiOperation({ summary: 'Staff order entry. Dine-in joins the table\'s running bill.' })
  create(@Param('businessId') businessId: string, @Req() req: any, @Body() dto: PosCreateOrderDto) {
    return this.pos.createOrder(businessId, req.user.sub, dto);
  }

  @Get(':businessId/orders')
  @ApiOperation({ summary: 'Order history with filters and cursor pagination' })
  list(@Param('businessId') businessId: string, @Req() req: any, @Query() query: OrderListQuery) {
    return this.pos.listOrders(businessId, req.user.sub, query);
  }

  @Get(':businessId/floor')
  @ApiOperation({ summary: 'Tables with their running bills' })
  floor(@Param('businessId') businessId: string, @Req() req: any) {
    return this.pos.floor(businessId, req.user.sub);
  }

  @Get('orders/:orderId')
  @ApiOperation({ summary: 'Order with lines, payments, refunds and audit trail' })
  get(@Param('orderId') orderId: string, @Req() req: any) {
    return this.pos.getOrder(orderId, req.user.sub);
  }

  @Post('orders/:orderId/items')
  addItems(@Param('orderId') orderId: string, @Req() req: any, @Body() dto: PosAddItemsDto) {
    return this.pos.addItems(orderId, req.user.sub, dto);
  }

  @Delete('orders/:orderId/items/:itemId')
  @ApiOperation({ summary: 'Void a line with a reason (cashier or manager)' })
  voidItem(@Param('orderId') orderId: string, @Param('itemId') itemId: string, @Req() req: any, @Body() dto: ReasonDto) {
    return this.pos.voidItem(orderId, itemId, req.user.sub, dto.reason);
  }

  @Patch('orders/:orderId/discount')
  @ApiOperation({ summary: 'Apply, change or remove the order discount' })
  discount(@Param('orderId') orderId: string, @Req() req: any, @Body() dto: DiscountDto) {
    return this.pos.setDiscount(orderId, req.user.sub, dto);
  }

  @Post('orders/:orderId/payments')
  @ApiOperation({ summary: 'Record one tender. Call repeatedly to split a bill across methods.' })
  pay(@Param('orderId') orderId: string, @Req() req: any, @Body() dto: PaymentDto) {
    return this.pos.recordPayment(orderId, req.user.sub, dto);
  }

  @Post('orders/:orderId/close')
  @ApiOperation({ summary: 'Close a fully paid bill' })
  close(@Param('orderId') orderId: string, @Req() req: any) {
    return this.pos.close(orderId, req.user.sub);
  }

  @Post('orders/:orderId/cancel')
  cancel(@Param('orderId') orderId: string, @Req() req: any, @Body() dto: ReasonDto) {
    return this.pos.cancelOrder(orderId, req.user.sub, dto.reason);
  }

  @Post('orders/:orderId/refunds')
  @ApiOperation({ summary: 'Counter refund on a closed bill (manager)' })
  refund(@Param('orderId') orderId: string, @Req() req: any, @Body() dto: RefundDto) {
    return this.pos.refund(orderId, req.user.sub, dto);
  }

  @Post('orders/:orderId/move')
  @ApiOperation({ summary: 'Move to another table; merges into its running bill if it has one' })
  move(@Param('orderId') orderId: string, @Req() req: any, @Body() dto: MoveTableDto) {
    return this.pos.moveTable(orderId, req.user.sub, dto);
  }
}

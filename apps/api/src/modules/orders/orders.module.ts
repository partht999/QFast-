import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { InventoryModule } from '../inventory/inventory.module';
import { PosController } from './pos.controller';
import { PosService } from './pos.service';

@Module({
  imports: [LoyaltyModule, InventoryModule],
  controllers: [OrdersController, PosController],
  providers: [OrdersService, PosService],
  exports: [OrdersService],
})
export class OrdersModule {}


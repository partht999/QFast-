import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PurchaseOrderStatus, StockMovementType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AccessService } from '../access/access.service';
import { STAFF_ROLES } from '../access/access.rules';
import { AuditService } from '../audit/audit.module';
import { EventsGateway } from '../events/events.gateway';
import { isLowStock, qty, recipeUsage, weightedAverageCost } from './stock-math';
import {
  AdjustStockDto,
  CreateInventoryItemDto,
  CreatePurchaseOrderDto,
  SetRecipeDto,
  SupplierDto,
  UpdateInventoryItemDto,
} from './inventory.dto';

const D = (value: Prisma.Decimal.Value) => new Prisma.Decimal(value);

type Tx = Prisma.TransactionClient;

@Injectable()
export class InventoryService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private audit: AuditService,
    private events: EventsGateway,
  ) {}

  // ── Ledger core ─────────────────────────────────────────────────────────────

  /**
   * The only function that changes stock. Locks the item row, appends a movement
   * with the resulting balance, and updates the cached balance, all in `tx`.
   * Returns null when the idempotency key was already used.
   */
  private async move(
    tx: Tx,
    input: {
      businessId: string;
      inventoryItemId: string;
      type: StockMovementType;
      quantity: Prisma.Decimal;
      unitCost?: Prisma.Decimal | null;
      reason?: string | null;
      referenceType?: string;
      referenceId?: string;
      userId?: string | null;
      idempotencyKey?: string;
      newCostPerUnit?: Prisma.Decimal;
    },
  ) {
    if (input.idempotencyKey) {
      const seen = await tx.stockMovement.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (seen) return null;
    }
    const locked = await tx.$queryRaw<Array<{ currentStock: Prisma.Decimal; businessId: string }>>`
      SELECT "currentStock", "businessId" FROM "InventoryItem" WHERE id = ${input.inventoryItemId} FOR UPDATE`;
    const row = locked[0];
    if (!row || row.businessId !== input.businessId) throw new NotFoundException('Stock item not found');
    const balanceAfter = qty(D(row.currentStock).add(input.quantity));
    await tx.inventoryItem.update({
      where: { id: input.inventoryItemId },
      data: {
        currentStock: balanceAfter,
        ...(input.newCostPerUnit ? { costPerUnit: input.newCostPerUnit } : {}),
      },
    });
    return tx.stockMovement.create({
      data: {
        businessId: input.businessId,
        inventoryItemId: input.inventoryItemId,
        type: input.type,
        quantity: qty(input.quantity),
        unitCost: input.unitCost ?? null,
        balanceAfter,
        reason: input.reason || null,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        userId: input.userId || null,
        idempotencyKey: input.idempotencyKey,
      },
    });
  }

  /**
   * Deduct recipe ingredients for a completed order. Called inside the order
   * completion transaction. Keyed per (order, ingredient) so retries are no-ops.
   * Stock may go negative: the sale happened, and the negative balance is the
   * signal that a purchase or count is missing.
   */
  async consumeForOrder(tx: Tx, businessId: string, orderId: string, userId?: string) {
    const items = await tx.orderItem.findMany({
      where: { orderId, voidedAt: null },
      select: { quantity: true, menuItem: { select: { recipeLines: { select: { inventoryItemId: true, quantity: true } } } } },
    });
    const usage = recipeUsage(items.map((item) => ({ quantity: item.quantity, recipe: item.menuItem.recipeLines })));
    // Lock in a stable order to avoid deadlocks between concurrent completions.
    const ids = Array.from(usage.keys()).sort();
    for (const inventoryItemId of ids) {
      await this.move(tx, {
        businessId,
        inventoryItemId,
        type: StockMovementType.SALE,
        quantity: usage.get(inventoryItemId)!.neg(),
        referenceType: 'ORDER',
        referenceId: orderId,
        userId,
        idempotencyKey: `sale:${orderId}:${inventoryItemId}`,
      });
    }
    if (ids.length) this.events.emitBusinessEvent(businessId, 'inventory:updated', { reason: 'sale' });
  }

  // ── Items ───────────────────────────────────────────────────────────────────

  async listItems(businessId: string, userId: string, filter: { q?: string; low?: boolean; includeInactive?: boolean }) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.stockView);
    const rows = await this.prisma.inventoryItem.findMany({
      where: {
        businessId,
        ...(filter.includeInactive ? {} : { isActive: true }),
        ...(filter.q ? { name: { contains: filter.q, mode: 'insensitive' } } : {}),
      },
      include: { _count: { select: { recipeLines: true } } },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    const items = rows.map((row) => ({
      ...row,
      isLow: isLowStock(row),
      stockValue: D(row.currentStock).gt(0) ? D(row.currentStock).mul(row.costPerUnit).toDecimalPlaces(2) : D(0),
      usedInDishes: row._count.recipeLines,
    }));
    return filter.low ? items.filter((item) => item.isLow) : items;
  }

  async summary(businessId: string, userId: string) {
    const items = await this.listItems(businessId, userId, {});
    const value = items.reduce((sum, item) => sum.add(item.stockValue), D(0));
    return {
      itemCount: items.length,
      lowStockCount: items.filter((item) => item.isLow).length,
      negativeCount: items.filter((item) => D(item.currentStock).lt(0)).length,
      stockValue: value.toDecimalPlaces(2),
      lowStock: items.filter((item) => item.isLow).slice(0, 10).map((item) => ({
        id: item.id,
        name: item.name,
        unit: item.unit,
        currentStock: item.currentStock,
        reorderLevel: item.reorderLevel,
      })),
    };
  }

  async createItem(businessId: string, userId: string, dto: CreateInventoryItemDto) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.manager);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const item = await tx.inventoryItem.create({
          data: {
            businessId,
            name: dto.name.trim(),
            unit: dto.unit,
            sku: dto.sku?.trim() || null,
            category: dto.category?.trim() || null,
            reorderLevel: dto.reorderLevel === undefined ? null : qty(dto.reorderLevel),
            costPerUnit: D(dto.costPerUnit || 0),
          },
        });
        if (dto.openingStock && dto.openingStock !== 0) {
          await this.move(tx, {
            businessId,
            inventoryItemId: item.id,
            type: StockMovementType.OPENING,
            quantity: qty(dto.openingStock),
            unitCost: D(dto.costPerUnit || 0),
            reason: 'Opening stock',
            userId,
          });
        }
        return tx.inventoryItem.findUniqueOrThrow({ where: { id: item.id } });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A stock item with that name already exists.');
      }
      throw error;
    }
  }

  async updateItem(itemId: string, userId: string, dto: UpdateInventoryItemDto) {
    const item = await this.requireItem(itemId, userId, STAFF_ROLES.manager);
    if (dto.unit && dto.unit !== item.unit) {
      const used = await this.prisma.stockMovement.count({ where: { inventoryItemId: itemId } });
      if (used) throw new ConflictException('The unit cannot change once stock has moved. Create a new item instead.');
    }
    try {
      return await this.prisma.inventoryItem.update({
        where: { id: itemId },
        data: {
          name: dto.name?.trim(),
          unit: dto.unit,
          sku: dto.sku === undefined ? undefined : dto.sku?.trim() || null,
          category: dto.category === undefined ? undefined : dto.category?.trim() || null,
          reorderLevel: dto.reorderLevel === undefined ? undefined : dto.reorderLevel === null ? null : qty(dto.reorderLevel),
          isActive: dto.isActive,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A stock item with that name already exists.');
      }
      throw error;
    }
  }

  /**
   * Manual stock change. Three modes:
   *  - ADJUSTMENT with `quantity` (signed): correction.
   *  - WASTAGE with `quantity` (positive amount lost): recorded as a negative movement.
   *  - ADJUSTMENT with `countedQuantity`: physical count; the difference is posted.
   */
  async adjust(itemId: string, userId: string, dto: AdjustStockDto) {
    const item = await this.requireItem(itemId, userId, STAFF_ROLES.manager);
    if (!dto.reason?.trim()) throw new BadRequestException('Give a reason for the stock change.');
    const movement = await this.prisma.$transaction(async (tx) => {
      let change: Prisma.Decimal;
      if (dto.countedQuantity !== undefined) {
        const [row] = await tx.$queryRaw<Array<{ currentStock: Prisma.Decimal }>>`
          SELECT "currentStock" FROM "InventoryItem" WHERE id = ${itemId} FOR UPDATE`;
        change = qty(D(dto.countedQuantity).sub(row.currentStock));
        if (change.isZero()) return null;
      } else {
        if (dto.quantity === undefined || dto.quantity === 0) throw new BadRequestException('Enter a quantity.');
        change = qty(dto.type === StockMovementType.WASTAGE ? -Math.abs(dto.quantity) : dto.quantity);
      }
      const created = await this.move(tx, {
        businessId: item.businessId,
        inventoryItemId: itemId,
        type: dto.type,
        quantity: change,
        unitCost: item.costPerUnit,
        reason: dto.countedQuantity !== undefined ? `Stock count: ${dto.reason.trim()}` : dto.reason.trim(),
        referenceType: dto.countedQuantity !== undefined ? 'COUNT' : 'MANUAL',
        userId,
        idempotencyKey: dto.idempotencyKey ? `adjust:${itemId}:${dto.idempotencyKey}` : undefined,
      });
      if (created) {
        await this.audit.record(
          {
            businessId: item.businessId,
            userId,
            action: dto.type === StockMovementType.WASTAGE ? 'stock.wastage' : 'stock.adjust',
            entity: 'InventoryItem',
            entityId: itemId,
            before: { stock: item.currentStock },
            after: { change: created.quantity, stock: created.balanceAfter, reason: created.reason },
          },
          tx,
        );
      }
      return created;
    });
    this.events.emitBusinessEvent(item.businessId, 'inventory:updated', { itemId });
    return { movement, item: await this.prisma.inventoryItem.findUnique({ where: { id: itemId } }) };
  }

  async movements(businessId: string, userId: string, filter: { itemId?: string; type?: StockMovementType; cursor?: string; take?: number }) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.stockView);
    const take = Math.min(Math.max(Number(filter.take) || 50, 1), 200);
    const rows = await this.prisma.stockMovement.findMany({
      where: { businessId, inventoryItemId: filter.itemId, type: filter.type },
      include: { inventoryItem: { select: { name: true, unit: true } } },
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > take;
    const items = hasMore ? rows.slice(0, take) : rows;
    return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
  }

  /** Consumption and wastage per item for a period. Uses ledger rows only. */
  async usageReport(businessId: string, userId: string, from: Date, to: Date) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.manager);
    const grouped = await this.prisma.stockMovement.groupBy({
      by: ['inventoryItemId', 'type'],
      where: { businessId, createdAt: { gte: from, lt: to }, type: { in: ['SALE', 'WASTAGE', 'PURCHASE'] } },
      _sum: { quantity: true },
    });
    const items = await this.prisma.inventoryItem.findMany({
      where: { id: { in: Array.from(new Set(grouped.map((row) => row.inventoryItemId))) } },
      select: { id: true, name: true, unit: true, costPerUnit: true },
    });
    return items.map((item) => {
      const sum = (type: string) => D(grouped.find((row) => row.inventoryItemId === item.id && row.type === type)?._sum.quantity || 0);
      const consumed = sum('SALE').abs();
      const wasted = sum('WASTAGE').abs();
      return {
        ...item,
        consumed,
        wasted,
        purchased: sum('PURCHASE'),
        consumedCost: consumed.mul(item.costPerUnit).toDecimalPlaces(2),
        wastedCost: wasted.mul(item.costPerUnit).toDecimalPlaces(2),
      };
    });
  }

  // ── Recipes ────────────────────────────────────────────────────────────────

  async getRecipe(menuItemId: string, userId: string) {
    const businessId = await this.access.requireMenuItem(userId, menuItemId, STAFF_ROLES.stockView);
    const menuItem = await this.prisma.menuItem.findUniqueOrThrow({
      where: { id: menuItemId },
      select: { id: true, name: true, price: true, recipeLines: { include: { inventoryItem: true } } },
    });
    const cost = menuItem.recipeLines.reduce((sum, line) => sum.add(D(line.quantity).mul(line.inventoryItem.costPerUnit)), D(0));
    const price = D(menuItem.price);
    return {
      businessId,
      menuItem: { id: menuItem.id, name: menuItem.name, price },
      lines: menuItem.recipeLines,
      cost: cost.toDecimalPlaces(2),
      foodCostPercent: price.gt(0) ? cost.div(price).mul(100).toDecimalPlaces(1) : null,
    };
  }

  async setRecipe(menuItemId: string, userId: string, dto: SetRecipeDto) {
    const businessId = await this.access.requireMenuItem(userId, menuItemId, STAFF_ROLES.manager);
    const ids = dto.lines.map((line) => line.inventoryItemId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('An ingredient is listed twice.');
    const owned = await this.prisma.inventoryItem.count({ where: { id: { in: ids }, businessId } });
    if (owned !== ids.length) throw new BadRequestException('An ingredient does not belong to this restaurant.');
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.recipeLine.findMany({ where: { menuItemId } });
      await tx.recipeLine.deleteMany({ where: { menuItemId } });
      if (dto.lines.length) {
        await tx.recipeLine.createMany({
          data: dto.lines.map((line) => ({ menuItemId, inventoryItemId: line.inventoryItemId, quantity: qty(line.quantity) })),
        });
      }
      await this.audit.record(
        { businessId, userId, action: 'recipe.set', entity: 'MenuItem', entityId: menuItemId, before, after: dto.lines },
        tx,
      );
    });
    return this.getRecipe(menuItemId, userId);
  }

  // ── Suppliers ──────────────────────────────────────────────────────────────

  async listSuppliers(businessId: string, userId: string) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.manager);
    return this.prisma.supplier.findMany({ where: { businessId }, orderBy: { name: 'asc' } });
  }

  async createSupplier(businessId: string, userId: string, dto: SupplierDto) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.manager);
    return this.prisma.supplier.create({ data: { businessId, ...this.cleanSupplier(dto) } });
  }

  async updateSupplier(supplierId: string, userId: string, dto: SupplierDto) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!supplier) throw new NotFoundException('Supplier not found');
    await this.access.requireStaff(userId, supplier.businessId, STAFF_ROLES.manager);
    return this.prisma.supplier.update({ where: { id: supplierId }, data: this.cleanSupplier(dto) });
  }

  private cleanSupplier(dto: SupplierDto) {
    return {
      name: dto.name.trim(),
      phone: dto.phone?.trim() || null,
      email: dto.email?.trim() || null,
      gstin: dto.gstin?.trim().toUpperCase() || null,
      notes: dto.notes?.trim() || null,
      isActive: dto.isActive ?? true,
    };
  }

  // ── Purchase orders ────────────────────────────────────────────────────────

  async listPurchaseOrders(businessId: string, userId: string, status?: PurchaseOrderStatus) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.manager);
    return this.prisma.purchaseOrder.findMany({
      where: { businessId, status },
      include: { supplier: { select: { id: true, name: true } }, lines: { include: { inventoryItem: { select: { name: true, unit: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createPurchaseOrder(businessId: string, userId: string, dto: CreatePurchaseOrderDto) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.manager);
    if (!dto.lines.length) throw new BadRequestException('Add at least one item.');
    if (dto.supplierId) {
      const supplier = await this.prisma.supplier.findFirst({ where: { id: dto.supplierId, businessId } });
      if (!supplier) throw new BadRequestException('Supplier not found');
    }
    const ids = Array.from(new Set(dto.lines.map((line) => line.inventoryItemId)));
    const owned = await this.prisma.inventoryItem.count({ where: { id: { in: ids }, businessId } });
    if (owned !== ids.length) throw new BadRequestException('An item does not belong to this restaurant.');
    const total = dto.lines.reduce((sum, line) => sum.add(D(line.quantity).mul(line.unitCost)), D(0));
    return this.prisma.purchaseOrder.create({
      data: {
        businessId,
        supplierId: dto.supplierId || null,
        reference: dto.reference?.trim() || null,
        notes: dto.notes?.trim() || null,
        status: dto.markOrdered ? PurchaseOrderStatus.ORDERED : PurchaseOrderStatus.DRAFT,
        orderedAt: dto.markOrdered ? new Date() : null,
        totalCost: total.toDecimalPlaces(2),
        createdBy: userId,
        lines: { create: dto.lines.map((line) => ({ inventoryItemId: line.inventoryItemId, quantity: qty(line.quantity), unitCost: D(line.unitCost) })) },
      },
      include: { lines: true },
    });
  }

  /**
   * Goods received. Posts one PURCHASE movement per line and updates each item's
   * weighted-average cost. The PO row is locked, so two receipts of the same PO
   * cannot both post stock.
   */
  async receivePurchaseOrder(purchaseOrderId: string, userId: string) {
    const po = await this.prisma.purchaseOrder.findUnique({ where: { id: purchaseOrderId } });
    if (!po) throw new NotFoundException('Purchase order not found');
    await this.access.requireStaff(userId, po.businessId, STAFF_ROLES.manager);
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PurchaseOrder" WHERE id = ${purchaseOrderId} FOR UPDATE`;
      const fresh = await tx.purchaseOrder.findUniqueOrThrow({ where: { id: purchaseOrderId }, include: { lines: true } });
      if (fresh.status === PurchaseOrderStatus.RECEIVED) throw new ConflictException('This purchase order was already received.');
      if (fresh.status === PurchaseOrderStatus.CANCELLED) throw new ConflictException('This purchase order was cancelled.');
      const lines = [...fresh.lines].sort((a, b) => a.inventoryItemId.localeCompare(b.inventoryItemId));
      for (const line of lines) {
        // Lock before reading, so the average is computed from the balance this receipt will update.
        await tx.$queryRaw`SELECT id FROM "InventoryItem" WHERE id = ${line.inventoryItemId} FOR UPDATE`;
        const item = await tx.inventoryItem.findUniqueOrThrow({ where: { id: line.inventoryItemId } });
        const newCost = weightedAverageCost({
          onHand: D(item.currentStock),
          currentCost: D(item.costPerUnit),
          received: D(line.quantity),
          receivedCost: D(line.unitCost),
        });
        await this.move(tx, {
          businessId: fresh.businessId,
          inventoryItemId: line.inventoryItemId,
          type: StockMovementType.PURCHASE,
          quantity: D(line.quantity),
          unitCost: D(line.unitCost),
          reason: fresh.reference ? `PO ${fresh.reference}` : 'Purchase received',
          referenceType: 'PURCHASE_ORDER',
          referenceId: fresh.id,
          userId,
          idempotencyKey: `po:${fresh.id}:${line.id}`,
          newCostPerUnit: newCost,
        });
      }
      return tx.purchaseOrder.update({
        where: { id: purchaseOrderId },
        data: { status: PurchaseOrderStatus.RECEIVED, receivedAt: new Date() },
        include: { lines: true },
      });
    });
    this.events.emitBusinessEvent(po.businessId, 'inventory:updated', { purchaseOrderId });
    return result;
  }

  async setPurchaseOrderStatus(purchaseOrderId: string, userId: string, status: 'ORDERED' | 'CANCELLED') {
    const po = await this.prisma.purchaseOrder.findUnique({ where: { id: purchaseOrderId } });
    if (!po) throw new NotFoundException('Purchase order not found');
    await this.access.requireStaff(userId, po.businessId, STAFF_ROLES.manager);
    const updated = await this.prisma.purchaseOrder.updateMany({
      where: { id: purchaseOrderId, status: { in: status === 'ORDERED' ? ['DRAFT'] : ['DRAFT', 'ORDERED'] } },
      data: { status, ...(status === 'ORDERED' ? { orderedAt: new Date() } : {}) },
    });
    if (!updated.count) throw new ConflictException(`This purchase order cannot be marked ${status.toLowerCase()}.`);
    return this.prisma.purchaseOrder.findUnique({ where: { id: purchaseOrderId } });
  }

  private async requireItem(itemId: string, userId: string, roles: readonly any[]) {
    const item = await this.prisma.inventoryItem.findUnique({ where: { id: itemId } });
    if (!item) throw new NotFoundException('Stock item not found');
    await this.access.requireStaff(userId, item.businessId, roles);
    return item;
  }
}

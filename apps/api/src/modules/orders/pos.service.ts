import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderSource, OrderStatus, PaymentStatus, Prisma, ServiceType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AccessService } from '../access/access.service';
import { STAFF_ROLES } from '../access/access.rules';
import { AuditService } from '../audit/audit.module';
import { EventsGateway } from '../events/events.gateway';
import { OrdersService } from './orders.service';
import { planTender, toPaise, validateDiscount } from './bill';
import { isTerminal } from './order-state';
import { paidTotal } from './payment-ledger';
import { resolveCustomer, isUniqueConflict } from '../../common/customer-identity';
import { normalizePhone } from '../../common/phone';
import { visitsAreOpen } from '../business/subscription-access';
import { DiscountDto, MoveTableDto, OrderListQuery, PaymentDto, PosAddItemsDto, PosCreateOrderDto, RefundDto } from './pos.dto';

type Tx = Prisma.TransactionClient;

const OPEN = { notIn: [OrderStatus.COMPLETED, OrderStatus.CANCELLED, OrderStatus.REJECTED] };

/**
 * Staff point of sale. Every mutation:
 *  1. checks the caller's role for the order's business,
 *  2. locks the order row (SELECT ... FOR UPDATE) inside a transaction,
 *  3. recomputes totals from line snapshots via the bill engine,
 *  4. writes an AuditLog row in the same transaction.
 * Totals, tax and payment amounts are always computed here, never taken from the client.
 */
@Injectable()
export class PosService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private audit: AuditService,
    private events: EventsGateway,
    private orders: OrdersService,
  ) {}

  private readonly detailInclude = {
    table: { select: { id: true, name: true, capacity: true } },
    queueToken: { select: { id: true, tokenNumber: true, status: true } },
    items: { include: { menuItem: { select: { id: true, name: true, isVeg: true } } }, orderBy: { createdAt: 'asc' as const } },
    payments: { include: { refunds: true }, orderBy: { createdAt: 'asc' as const } },
  };

  // ── Create & add ────────────────────────────────────────────────────────────

  async createOrder(businessId: string, userId: string, dto: PosCreateOrderDto) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.floor);
    const access = await visitsAreOpen(this.prisma, businessId);
    if (!access.open) throw new ForbiddenException('Ordering is paused because this business plan has expired.');

    const idempotencyKey = dto.idempotencyKey ? `pos:${businessId}:${dto.idempotencyKey}` : undefined;
    if (idempotencyKey) {
      const replay = await this.prisma.order.findUnique({ where: { idempotencyKey }, include: this.detailInclude });
      if (replay) return { order: replay, appended: false, replayed: true };
    }

    const phone = this.phone(dto.customerPhone);
    if (dto.serviceType === ServiceType.DINE_IN && !dto.tableId) throw new BadRequestException('Choose a table for dine-in.');
    if (dto.serviceType === ServiceType.DELIVERY && (!phone || !dto.deliveryAddress?.trim())) {
      throw new BadRequestException('Delivery needs a phone number and an address.');
    }
    const lines = await this.orders.pricedLines(businessId, dto.items);

    let customerId: string | undefined;
    if (phone) {
      const customer = await resolveCustomer(this.prisma, phone, dto.customerName?.trim() || undefined);
      customerId = customer.id;
      await this.prisma.customerBusiness.upsert({
        where: { customerId_businessId: { customerId: customer.id, businessId } },
        update: {},
        create: { customerId: customer.id, businessId, visitCount: 0 },
      });
    }

    const branch = await this.prisma.businessBranch.findFirst({ where: { businessId }, select: { id: true } });

    let result: { order: any; appended: boolean };
    try {
      result = await this.prisma.$transaction(async (tx) => {
        let tableId: string | undefined;
        if (dto.serviceType === ServiceType.DINE_IN) {
          const table = await tx.table.findFirst({ where: { id: dto.tableId, businessId, isActive: true } });
          if (!table) throw new BadRequestException('That table is not available.');
          await tx.$queryRaw`SELECT id FROM "Table" WHERE id = ${table.id} FOR UPDATE`;
          tableId = table.id;
          // One open bill per table: new items join the running bill.
          const running = await tx.order.findFirst({ where: { tableId, status: OPEN }, orderBy: { createdAt: 'desc' } });
          if (running) {
            await this.appendLines(tx, running.id, lines);
            await this.audit.record({ businessId, userId, action: 'order.items_added', entity: 'Order', entityId: running.id, after: { lines: lines.length } }, tx);
            return { order: await this.detail(tx, running.id), appended: true };
          }
        }
        const created = await tx.order.create({
          data: {
            businessId,
            branchId: branch?.id,
            tableId,
            customerId,
            customerName: dto.customerName?.trim() || (dto.serviceType === ServiceType.DINE_IN ? null : this.defaultName(dto.serviceType)),
            customerPhone: phone,
            source: OrderSource.POS,
            serviceType: dto.serviceType,
            status: OrderStatus.PENDING,
            guestCount: dto.guestCount,
            deliveryAddress: dto.deliveryAddress?.trim() || null,
            specialInstructions: dto.specialInstructions?.trim() || null,
            createdByUserId: userId,
            idempotencyKey,
            subtotal: 0,
            totalAmount: 0,
            items: { create: lines.map((line) => this.orders.itemData(line, OrderStatus.PENDING)) },
          },
        });
        await this.orders.recomputeTotals(tx, created.id, 0);
        await this.orders.syncPendingPayment(tx, created.id);
        await this.audit.record(
          { businessId, userId, action: 'order.create', entity: 'Order', entityId: created.id, after: { serviceType: dto.serviceType, tableId, lines: lines.length } },
          tx,
        );
        return { order: await this.detail(tx, created.id), appended: false };
      });
    } catch (error) {
      if (idempotencyKey && isUniqueConflict(error)) {
        const replay = await this.prisma.order.findUnique({ where: { idempotencyKey }, include: this.detailInclude });
        if (replay) return { order: replay, appended: false, replayed: true };
      }
      throw error;
    }

    if (result.appended) this.events.emitOrderUpdate(businessId, result.order.id, { type: 'ORDER_ITEMS_ADDED', order: result.order });
    else this.events.emitNewOrder(businessId, result.order);
    return { ...result, replayed: false };
  }

  async addItems(orderId: string, userId: string, dto: PosAddItemsDto) {
    const businessId = await this.access.requireOrder(userId, orderId, STAFF_ROLES.floor);
    const lines = await this.orders.pricedLines(businessId, dto.items);
    const order = await this.prisma.$transaction(async (tx) => {
      const current = await this.lock(tx, orderId);
      if (isTerminal(current.status)) throw new ConflictException('This bill is closed. Start a new order.');
      await this.appendLines(tx, orderId, lines);
      await this.audit.record({ businessId, userId, action: 'order.items_added', entity: 'Order', entityId: orderId, after: { lines: lines.length } }, tx);
      return this.detail(tx, orderId);
    });
    this.events.emitOrderUpdate(businessId, orderId, { type: 'ORDER_ITEMS_ADDED', order });
    return order;
  }

  private async appendLines(tx: Tx, orderId: string, lines: Awaited<ReturnType<OrdersService['pricedLines']>>) {
    const current = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    // New items go back to the kitchen. A READY ticket returns to PREPARING.
    const status = current.status === OrderStatus.READY ? OrderStatus.PREPARING : current.status;
    await tx.order.update({
      where: { id: orderId },
      data: {
        status,
        servedAt: null,
        items: { create: lines.map((line) => this.orders.itemData(line, OrderStatus.PENDING)) },
      },
    });
    await this.orders.recomputeTotals(tx, orderId);
    await this.orders.syncPendingPayment(tx, orderId);
  }

  // ── Corrections ────────────────────────────────────────────────────────────

  async voidItem(orderId: string, itemId: string, userId: string, reason: string) {
    const businessId = await this.access.requireOrder(userId, orderId, STAFF_ROLES.cashier);
    const order = await this.prisma.$transaction(async (tx) => {
      const current = await this.lock(tx, orderId);
      if (isTerminal(current.status)) throw new ConflictException('This bill is closed.');
      const item = await tx.orderItem.findFirst({ where: { id: itemId, orderId } });
      if (!item) throw new NotFoundException('Item not found on this order');
      if (item.voidedAt) throw new ConflictException('That item is already voided.');
      const live = await tx.orderItem.count({ where: { orderId, voidedAt: null } });
      if (live <= 1) throw new ConflictException('This is the last item. Cancel the order instead.');
      await tx.orderItem.update({
        where: { id: itemId },
        data: { voidedAt: new Date(), voidReason: reason.trim(), voidedBy: userId, status: OrderStatus.CANCELLED },
      });
      const updated = await this.orders.recomputeTotals(tx, orderId);
      this.assertNotOverpaid(updated.totalAmount, current.payments);
      await this.orders.syncPendingPayment(tx, orderId);
      await this.audit.record(
        {
          businessId,
          userId,
          action: 'order.item_voided',
          entity: 'Order',
          entityId: orderId,
          before: { itemId, quantity: item.quantity, totalPrice: item.totalPrice, orderTotal: current.totalAmount },
          after: { reason: reason.trim(), orderTotal: updated.totalAmount },
        },
        tx,
      );
      return this.detail(tx, orderId);
    });
    this.events.emitOrderUpdate(businessId, orderId, { type: 'ORDER_ITEM_VOIDED', order });
    return order;
  }

  async setDiscount(orderId: string, userId: string, dto: DiscountDto) {
    const businessId = await this.access.requireOrder(userId, orderId, STAFF_ROLES.cashier);
    const removing = !dto.kind;
    if (!removing && (dto.value === undefined || dto.value <= 0)) throw new BadRequestException('Enter a discount amount.');
    const order = await this.prisma.$transaction(async (tx) => {
      const current = await this.lock(tx, orderId);
      if (isTerminal(current.status)) throw new ConflictException('This bill is closed.');
      if (!removing) {
        try {
          validateDiscount({ kind: dto.kind!, value: dto.value! }, toPaise(Number(current.subtotal)));
        } catch (error) {
          throw new BadRequestException(error instanceof Error ? error.message : 'Invalid discount');
        }
      }
      await tx.order.update({
        where: { id: orderId },
        data: {
          discountKind: removing ? null : dto.kind,
          discountValue: removing ? null : new Prisma.Decimal(dto.value!),
          discountReason: removing ? null : dto.reason.trim(),
        },
      });
      const updated = await this.orders.recomputeTotals(tx, orderId);
      this.assertNotOverpaid(updated.totalAmount, current.payments);
      await this.orders.syncPendingPayment(tx, orderId);
      await this.audit.record(
        {
          businessId,
          userId,
          action: removing ? 'order.discount_removed' : 'order.discount_applied',
          entity: 'Order',
          entityId: orderId,
          before: { kind: current.discountKind, value: current.discountValue, discountAmount: current.discountAmount, total: current.totalAmount },
          after: { kind: dto.kind || null, value: dto.value ?? null, discountAmount: updated.discountAmount, total: updated.totalAmount, reason: dto.reason.trim() },
        },
        tx,
      );
      return this.detail(tx, orderId);
    });
    this.events.emitOrderUpdate(businessId, orderId, { type: 'ORDER_DISCOUNT', order });
    return order;
  }

  // ── Money ──────────────────────────────────────────────────────────────────

  /**
   * Record one tender (cash, card or UPI at the counter). Several tenders can
   * settle one bill (split payment). A retried request with the same key returns
   * the current order without recording twice.
   */
  async recordPayment(orderId: string, userId: string, dto: PaymentDto) {
    const businessId = await this.access.requireOrder(userId, orderId, STAFF_ROLES.cashier);
    const key = `tender:${orderId}:${dto.idempotencyKey}`;
    const prior = await this.prisma.payment.findUnique({ where: { idempotencyKey: key } });
    if (prior) return { order: await this.detail(this.prisma, orderId), change: Number((prior.metadata as any)?.change || 0), replayed: true };

    let change = 0;
    try {
      const order = await this.prisma.$transaction(async (tx) => {
        const current = await this.lock(tx, orderId);
        if (isTerminal(current.status)) throw new ConflictException('This bill is closed.');
        let plan;
        try {
          plan = planTender({
            totalAmount: Number(current.totalAmount),
            paidAmount: paidTotal(current.payments),
            tendered: dto.amount,
            method: dto.method,
          });
        } catch (error) {
          throw new ConflictException(error instanceof Error ? error.message : 'Payment could not be recorded.');
        }
        change = plan.change;
        const payment = await tx.payment.create({
          data: {
            orderId,
            businessId,
            amount: new Prisma.Decimal(plan.applied),
            method: dto.method,
            status: PaymentStatus.PAID,
            paidAt: new Date(),
            receivedBy: userId,
            idempotencyKey: key,
            metadata: { tendered: dto.amount, change: plan.change, reference: dto.reference || null, channel: 'POS' },
          },
        });
        await this.orders.syncPendingPayment(tx, orderId);
        await this.audit.record(
          { businessId, userId, action: 'payment.recorded', entity: 'Order', entityId: orderId, after: { paymentId: payment.id, method: dto.method, amount: plan.applied, change: plan.change, remaining: plan.remaining } },
          tx,
        );
        return this.detail(tx, orderId);
      });
      this.events.emitOrderUpdate(businessId, orderId, { type: 'ORDER_PAYMENT', order });
      return { order, change, replayed: false };
    } catch (error) {
      if (isUniqueConflict(error)) {
        return { order: await this.detail(this.prisma, orderId), change, replayed: true };
      }
      throw error;
    }
  }

  /**
   * Cancel an open order with a reason. Unconfirmed "amount due" rows are removed.
   * Money already collected stays on record and is returned through a refund,
   * which keeps the cash drawer reconcilable.
   */
  async cancelOrder(orderId: string, userId: string, reason: string) {
    const businessId = await this.access.requireOrder(userId, orderId, STAFF_ROLES.cashier);
    const order = await this.prisma.$transaction(async (tx) => {
      const current = await this.lock(tx, orderId);
      if (isTerminal(current.status)) throw new ConflictException('This order is already closed.');
      await tx.payment.deleteMany({ where: { orderId, status: { in: ['PENDING', 'FAILED'] }, refunds: { none: {} } } });
      await tx.orderItem.updateMany({ where: { orderId, voidedAt: null }, data: { status: OrderStatus.CANCELLED } });
      await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.CANCELLED, cancelReason: reason.trim(), cancelledAt: new Date() },
      });
      await this.audit.record(
        { businessId, userId, action: 'order.cancelled', entity: 'Order', entityId: orderId, before: { status: current.status, total: current.totalAmount, paid: paidTotal(current.payments) }, after: { reason: reason.trim() } },
        tx,
      );
      return this.detail(tx, orderId);
    });
    this.events.emitOrderUpdate(businessId, orderId, { type: 'ORDER_CANCELLED', order });
    return { order, refundDue: paidTotal(order.payments) };
  }

  /**
   * Counter refund against one confirmed payment of a closed (completed or
   * cancelled) order. Online (gateway) refunds are not available until a
   * payment gateway is configured.
   */
  async refund(orderId: string, userId: string, dto: RefundDto) {
    const businessId = await this.access.requireOrder(userId, orderId, STAFF_ROLES.manager);
    const key = `refund:${orderId}:${dto.idempotencyKey}`;
    const prior = await this.prisma.refund.findUnique({ where: { idempotencyKey: key } });
    if (prior) return { order: await this.detail(this.prisma, orderId), replayed: true };

    try {
      const order = await this.prisma.$transaction(async (tx) => {
        const current = await this.lock(tx, orderId);
        if (!isTerminal(current.status)) {
          throw new ConflictException('Refunds are made on closed bills. For an open bill, void the item or change the discount instead.');
        }
        await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${dto.paymentId} FOR UPDATE`;
        const payment = await tx.payment.findFirst({ where: { id: dto.paymentId, orderId }, include: { refunds: true } });
        if (!payment) throw new NotFoundException('Payment not found on this order');
        if (payment.method === 'RAZORPAY_ONLINE') {
          throw new ConflictException('Online refunds need the payment gateway, which is not connected yet. Refund at the counter instead.');
        }
        if (payment.status !== PaymentStatus.PAID && payment.status !== PaymentStatus.PARTIALLY_REFUNDED) {
          throw new ConflictException('Only a confirmed payment can be refunded.');
        }
        const refunded = payment.refunds.reduce((sum, row) => sum + toPaise(Number(row.amount)), 0);
        const refundable = toPaise(Number(payment.amount)) - refunded;
        const amount = toPaise(dto.amount);
        if (amount > refundable) throw new ConflictException(`At most ₹${(refundable / 100).toFixed(2)} can be refunded on this payment.`);
        await tx.refund.create({
          data: {
            paymentId: payment.id,
            amount: new Prisma.Decimal(amount / 100),
            reason: dto.reason.trim(),
            status: 'COMPLETED',
            createdBy: userId,
            idempotencyKey: key,
          },
        });
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: amount === refundable ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED },
        });
        await this.audit.record(
          { businessId, userId, action: 'payment.refunded', entity: 'Order', entityId: orderId, after: { paymentId: payment.id, method: payment.method, amount: amount / 100, reason: dto.reason.trim() } },
          tx,
        );
        return this.detail(tx, orderId);
      });
      this.events.emitOrderUpdate(businessId, orderId, { type: 'ORDER_REFUND', order });
      return { order, replayed: false };
    } catch (error) {
      if (isUniqueConflict(error)) return { order: await this.detail(this.prisma, orderId), replayed: true };
      throw error;
    }
  }

  /** Settle: close a fully paid bill. A READY order is marked served on close. */
  async close(orderId: string, userId: string) {
    await this.access.requireOrder(userId, orderId, STAFF_ROLES.cashier);
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (!order.servedAt) {
      if (order.status !== OrderStatus.READY) throw new ConflictException('The kitchen has not finished this order yet.');
      await this.prisma.order.updateMany({ where: { id: orderId, status: OrderStatus.READY, servedAt: null }, data: { servedAt: new Date() } });
    }
    await this.orders.closeBill(orderId, userId);
    return this.detail(this.prisma, orderId);
  }

  // ── Tables ─────────────────────────────────────────────────────────────────

  /**
   * Move a dine-in order to another table. If the target table already has an
   * open bill, the two bills are merged into the target: lines and confirmed
   * payments move across, and the source is closed with reason "Merged".
   */
  async moveTable(orderId: string, userId: string, dto: MoveTableDto) {
    const businessId = await this.access.requireOrder(userId, orderId, STAFF_ROLES.floor);
    const result = await this.prisma.$transaction(async (tx) => {
      const target = await tx.table.findFirst({ where: { id: dto.tableId, businessId, isActive: true } });
      if (!target) throw new BadRequestException('That table is not available.');
      const current = await this.lock(tx, orderId);
      if (isTerminal(current.status)) throw new ConflictException('This bill is closed.');
      if (current.tableId === target.id) return { order: await this.detail(tx, orderId), merged: false };
      await tx.$queryRaw`SELECT id FROM "Table" WHERE id = ${target.id} FOR UPDATE`;
      const occupant = await tx.order.findFirst({ where: { tableId: target.id, status: OPEN, id: { not: orderId } } });
      if (!occupant) {
        await tx.order.update({ where: { id: orderId }, data: { tableId: target.id, serviceType: ServiceType.DINE_IN } });
        await this.audit.record({ businessId, userId, action: 'order.table_moved', entity: 'Order', entityId: orderId, before: { tableId: current.tableId }, after: { tableId: target.id } }, tx);
        return { order: await this.detail(tx, orderId), merged: false };
      }
      await this.lock(tx, occupant.id);
      if (current.discountKind || occupant.discountKind) {
        throw new ConflictException('Remove discounts from both bills before merging them.');
      }
      await tx.orderItem.updateMany({ where: { orderId }, data: { orderId: occupant.id } });
      await tx.payment.updateMany({ where: { orderId, status: { notIn: ['PENDING', 'FAILED'] } }, data: { orderId: occupant.id } });
      await tx.payment.deleteMany({ where: { orderId, status: { in: ['PENDING', 'FAILED'] }, refunds: { none: {} } } });
      await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.CANCELLED, cancelReason: `Merged into ${target.name}`, cancelledAt: new Date(), subtotal: 0, taxAmount: 0, tipAmount: 0, discountAmount: 0, totalAmount: 0 },
      });
      const nextStatus = occupant.status === OrderStatus.READY && current.status !== OrderStatus.READY ? OrderStatus.PREPARING : occupant.status;
      await tx.order.update({ where: { id: occupant.id }, data: { status: nextStatus, servedAt: null, tipAmount: new Prisma.Decimal(Number(occupant.tipAmount) + Number(current.tipAmount)) } });
      await this.orders.recomputeTotals(tx, occupant.id);
      await this.orders.syncPendingPayment(tx, occupant.id);
      await this.audit.record({ businessId, userId, action: 'order.merged', entity: 'Order', entityId: occupant.id, after: { mergedFrom: orderId, fromTableId: current.tableId } }, tx);
      return { order: await this.detail(tx, occupant.id), merged: true, closedOrderId: orderId };
    });
    this.events.emitOrderUpdate(businessId, result.order.id, { type: 'ORDER_TABLE_MOVED', order: result.order });
    this.events.emitBusinessEvent(businessId, 'table:updated', { orderId });
    return result;
  }

  /** Floor plan: every active table with its running bill, for the POS table picker. */
  async floor(businessId: string, userId: string) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.floor);
    const tables = await this.prisma.table.findMany({
      where: { businessId, isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        capacity: true,
        orders: {
          where: { status: OPEN },
          select: { id: true, status: true, totalAmount: true, createdAt: true, servedAt: true, guestCount: true, payments: { select: { status: true, amount: true } }, _count: { select: { items: { where: { voidedAt: null } } } } },
          take: 1,
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    return tables
      .map((table) => {
        const order = table.orders[0];
        return {
          id: table.id,
          name: table.name,
          capacity: table.capacity,
          state: order ? (order.servedAt || order.status === 'READY' ? 'SERVED' : 'OCCUPIED') : 'FREE',
          order: order
            ? {
                id: order.id,
                status: order.status,
                totalAmount: order.totalAmount,
                paidAmount: paidTotal(order.payments),
                itemCount: order._count.items,
                guestCount: order.guestCount,
                openedAt: order.createdAt,
              }
            : null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

  // ── Reads ──────────────────────────────────────────────────────────────────

  async getOrder(orderId: string, userId: string) {
    const businessId = await this.access.requireOrder(userId, orderId, STAFF_ROLES.floor);
    const [order, trail] = await Promise.all([
      this.detail(this.prisma, orderId),
      this.prisma.auditLog.findMany({
        where: { businessId, entity: 'Order', entityId: orderId },
        include: { user: { select: { email: true } } },
        orderBy: { createdAt: 'asc' },
        take: 100,
      }),
    ]);
    return { ...order, auditTrail: trail };
  }

  async listOrders(businessId: string, userId: string, query: OrderListQuery) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.floor);
    const take = query.take || 30;
    const where: Prisma.OrderWhereInput = { businessId };
    if (query.status === 'OPEN') where.status = OPEN;
    else if (query.status) where.status = query.status as OrderStatus;
    if (query.serviceType) where.serviceType = query.serviceType;
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: this.date(query.from) } : {}),
        ...(query.to ? { lt: this.date(query.to) } : {}),
      };
    }
    if (query.q) {
      const q = query.q.trim();
      where.OR = [
        { id: { endsWith: q.toLowerCase() } },
        { customerName: { contains: q, mode: 'insensitive' } },
        { customerPhone: { contains: q.replace(/\D/g, '') || q } },
        { table: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }
    const rows = await this.prisma.order.findMany({
      where,
      select: {
        id: true,
        status: true,
        source: true,
        serviceType: true,
        customerName: true,
        totalAmount: true,
        discountAmount: true,
        createdAt: true,
        cancelReason: true,
        table: { select: { name: true } },
        queueToken: { select: { tokenNumber: true } },
        payments: { select: { status: true, amount: true, method: true } },
        _count: { select: { items: { where: { voidedAt: null } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > take;
    const items = (hasMore ? rows.slice(0, take) : rows).map((row) => ({
      ...row,
      paidAmount: paidTotal(row.payments),
      itemCount: row._count.items,
    }));
    return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private async lock(tx: Tx, orderId: string) {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { payments: true } });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  private detail(client: Tx | PrismaService, orderId: string) {
    return client.order.findUniqueOrThrow({ where: { id: orderId }, include: this.detailInclude });
  }

  private assertNotOverpaid(total: Prisma.Decimal | number, payments: Array<{ status: string; amount: unknown }>) {
    if (toPaise(paidTotal(payments)) > toPaise(Number(total))) {
      throw new ConflictException('More has already been paid than the new total. Close the bill and refund the difference instead.');
    }
  }

  private phone(raw?: string) {
    if (!raw?.trim()) return undefined;
    try {
      return normalizePhone(raw);
    } catch {
      throw new BadRequestException('Enter a valid phone number');
    }
  }

  private date(value: string) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new BadRequestException('Invalid date');
    return date;
  }

  private defaultName(type: ServiceType) {
    return type === ServiceType.DELIVERY ? 'Delivery' : 'Takeaway';
  }
}

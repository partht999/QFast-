import { Global, Injectable, Module } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type AuditEntry = {
  businessId: string;
  userId?: string | null;
  action: string;
  entity: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
};

/**
 * Append-only record of sensitive actions (discounts, voids, cancellations,
 * refunds, stock adjustments). Pass the transaction client so the audit row
 * commits or rolls back together with the change it describes.
 */
@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async record(entry: AuditEntry, tx?: Prisma.TransactionClient) {
    const client = tx || this.prisma;
    await client.auditLog.create({
      data: {
        businessId: entry.businessId,
        userId: entry.userId || null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        before: toJson(entry.before),
        after: toJson(entry.after),
      },
    });
  }

  async list(businessId: string, options: { entity?: string; entityId?: string; take?: number; cursor?: string }) {
    const take = Math.min(Math.max(options.take || 50, 1), 200);
    const rows = await this.prisma.auditLog.findMany({
      where: { businessId, entity: options.entity, entityId: options.entityId },
      include: { user: { select: { email: true } } },
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > take;
    const items = hasMore ? rows.slice(0, take) : rows;
    return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
  }
}

function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}

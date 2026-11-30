import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { CreateMenuItemDto, UpdateMenuItemDto } from './dto/create-item.dto';
import { AccessService } from '../access/access.service';
import { STAFF_ROLES } from '../access/access.rules';

@Injectable()
export class MenuService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
  ) {}

  async getPublicMenuBySlug(slug: string) {
    const business = await this.prisma.business.findUnique({
      where: { slug },
      include: {
        menus: {
          where: { isActive: true },
          take: 1,
          include: {
            categories: {
              where: { isActive: true },
              orderBy: { sortOrder: 'asc' },
              include: {
                items: {
                  where: { isAvailable: true, isArchived: false },
                  orderBy: { sortOrder: 'asc' },
                  include: {
                    variants: true,
                    addons: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!business) throw new NotFoundException('Restaurant not found');
    return {
      businessId: business.id,
      businessName: business.name,
      currencyCode: business.currencyCode,
      menu: business.menus[0] || null,
    };
  }

  async getBusinessMenu(businessId: string, userId: string) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.manager);
    let menu = await this.prisma.menu.findFirst({
      where: { businessId, isDefault: true },
      include: {
        categories: {
          orderBy: { sortOrder: 'asc' },
          include: {
            items: {
              where: { isArchived: false },
              orderBy: { sortOrder: 'asc' },
              include: { variants: true, addons: true },
            },
          },
        },
      },
    });

    // If none exists, create default menu
    if (!menu) {
      menu = await this.prisma.menu.create({
        data: {
          businessId,
          name: 'Main Menu',
          isDefault: true,
        },
        include: {
          categories: {
            include: {
              items: { include: { variants: true, addons: true } },
            },
          },
        },
      });
    }

    return menu;
  }

  async createCategory(businessId: string, dto: CreateCategoryDto, userId: string) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.manager);
    const menu = await this.getBusinessMenu(businessId, userId);
    return this.prisma.menuCategory.create({
      data: {
        menuId: menu.id,
        name: dto.name,
        description: dto.description,
        sortOrder: dto.sortOrder || 0,
      },
    });
  }

  async updateCategory(id: string, dto: Partial<CreateCategoryDto>, userId: string) {
    await this.access.requireMenuCategory(userId, id, STAFF_ROLES.manager);
    return this.prisma.menuCategory.update({
      where: { id },
      data: dto,
    });
  }

  async deleteCategory(id: string, userId: string) {
    await this.access.requireMenuCategory(userId, id, STAFF_ROLES.manager);
    const live = await this.prisma.menuItem.count({ where: { categoryId: id, isArchived: false } });
    if (live > 0) {
      throw new ConflictException('Move or delete the dishes in this category first.');
    }
    const archived = await this.prisma.menuItem.count({ where: { categoryId: id } });
    if (archived > 0) {
      // Archived dishes keep their sales history, so the category is hidden rather than removed.
      return this.prisma.menuCategory.update({ where: { id }, data: { isActive: false } });
    }
    return this.prisma.menuCategory.delete({ where: { id } });
  }

  async createItem(dto: CreateMenuItemDto, userId: string) {
    await this.access.requireMenuCategory(userId, dto.categoryId, STAFF_ROLES.manager);
    return this.prisma.menuItem.create({
      data: {
        categoryId: dto.categoryId,
        name: dto.name,
        price: dto.price,
        description: dto.description,
        servedAs: dto.servedAs,
        badge: dto.badge || null,
        imageUrl: dto.imageUrl,
        isVeg: dto.isVeg ?? true,
        prepTimeMinutes: dto.prepTimeMinutes || 15,
        taxRate: dto.taxRate ?? 0,
      },
    });
  }

  async updateItem(id: string, dto: UpdateMenuItemDto, userId: string) {
    await this.access.requireMenuItem(userId, id, STAFF_ROLES.manager);
    return this.prisma.menuItem.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.badge !== undefined ? { badge: dto.badge || null } : {}),
      },
    });
  }

  async toggleItemAvailability(id: string, userId: string) {
    await this.access.requireMenuItem(userId, id, STAFF_ROLES.manager);
    const item = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Item not found');

    return this.prisma.menuItem.update({
      where: { id },
      data: { isAvailable: !item.isAvailable },
    });
  }

  /**
   * Dishes that appear on any bill are archived, not deleted: past bills, reports
   * and refunds must still resolve the dish. Unsold dishes are removed outright.
   */
  async deleteItem(id: string, userId: string) {
    await this.access.requireMenuItem(userId, id, STAFF_ROLES.manager);
    const sold = await this.prisma.orderItem.count({ where: { menuItemId: id } });
    if (sold > 0) {
      return this.prisma.menuItem.update({
        where: { id },
        data: { isArchived: true, isAvailable: false },
      });
    }
    await this.prisma.$transaction([
      this.prisma.feedbackItemRating.deleteMany({ where: { menuItemId: id } }),
      this.prisma.menuItem.delete({ where: { id } }),
    ]);
    return { id, deleted: true };
  }

  /** Menu for staff order entry (POS). Available to floor staff, not just managers. */
  async getSellableMenu(businessId: string, userId: string) {
    await this.access.requireStaff(userId, businessId, STAFF_ROLES.floor);
    return this.prisma.menuCategory.findMany({
      where: { isActive: true, menu: { businessId, isActive: true } },
      orderBy: { sortOrder: 'asc' },
      include: {
        items: {
          where: { isArchived: false },
          orderBy: { sortOrder: 'asc' },
          include: { variants: true, addons: true },
        },
      },
    });
  }
}


import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { Repository } from 'typeorm';
import { BusinessDto } from '../business/business.mappers';
import { BusinessesService } from '../business/businesses.service';
import { Business } from '../business/entities/business.entity';
import { notFound } from '../common/errors/app-error';
import { Paginated, PaginationDto } from '../common/dtos/pagination.dto';
import { CurrentUser } from '../common/tenancy/tenancy.decorators';
import type { AuthUser } from '../common/tenancy/tenant-context';
import { nationalNumber } from '../common/text/text';
import { PLATFORM_PERMISSIONS } from './platform.constants';
import { RequirePlatformPermission } from './super-admin.guard';

class AdminBusinessesQuery extends PaginationDto {
  @ApiPropertyOptional({ enum: ['active', 'suspended', 'closed'] })
  @IsOptional()
  @IsIn(['active', 'suspended', 'closed'])
  status?: Business['status'];
}

class SuspendDto {
  @IsString()
  @Length(3, 500)
  reason: string;
}

class ReactivateDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export interface AdminBusinessRow {
  id: string;
  name: string;
  slug: string;
  status: Business['status'];
  suspendedReason: string | null;
  owner: { id: string; name: string; phone: string | null };
  branchCount: number;
  memberCount: number;
  createdAt: string;
}

@ApiTags('admin')
@Controller('admin/businesses')
export class AdminBusinessesController {
  constructor(
    @InjectRepository(Business)
    private readonly businesses: Repository<Business>,
    private readonly businessesService: BusinessesService,
  ) {}

  @Get()
  @RequirePlatformPermission(PLATFORM_PERMISSIONS.BUSINESSES_VIEW)
  async list(
    @Query() query: AdminBusinessesQuery,
  ): Promise<Paginated<AdminBusinessRow>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.businesses
      .createQueryBuilder('b')
      .innerJoinAndSelect('b.owner', 'owner')
      .loadRelationCountAndMap('b.branchCount', 'b.branches')
      .orderBy('b.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status)
      qb.andWhere('b.status = :status', { status: query.status });
    if (query.q) {
      qb.andWhere('(b.name ILIKE :q OR b.slug ILIKE :q)', {
        q: `%${query.q}%`,
      });
    }
    const [rows, total] = await qb.getManyAndCount();

    const memberCounts: Array<{ business_id: string; count: string }> =
      rows.length
        ? await this.businesses.query(
            `SELECT business_id, COUNT(*) AS count FROM memberships
           WHERE status = 'active' AND business_id = ANY($1) GROUP BY business_id`,
            [rows.map((row) => row.id)],
          )
        : [];
    const members = new Map(
      memberCounts.map((m) => [m.business_id, Number(m.count)]),
    );

    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        status: row.status,
        suspendedReason: row.suspended_reason,
        owner: {
          id: row.owner.id,
          name: row.owner.display_name,
          phone: row.owner.phone_e164
            ? nationalNumber(row.owner.phone_e164)
            : null,
        },
        branchCount: (row as Business & { branchCount: number }).branchCount,
        memberCount: members.get(row.id) ?? 0,
        createdAt: row.created_at.toISOString(),
      })),
      total,
      page,
      limit,
    };
  }

  @Get(':id')
  @RequirePlatformPermission(PLATFORM_PERMISSIONS.BUSINESSES_VIEW)
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<BusinessDto> {
    const business = await this.businesses.findOne({ where: { id } });
    if (!business) throw notFound('businessNotFound', 'Business not found');
    return this.businessesService.toDto(business);
  }

  @Post(':id/suspend')
  @HttpCode(200)
  @RequirePlatformPermission(PLATFORM_PERMISSIONS.BUSINESSES_MANAGE)
  suspend(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspendDto,
  ): Promise<BusinessDto> {
    return this.businessesService.setStatus(id, 'suspended', {
      userId: user.id,
      reason: dto.reason,
    });
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  @RequirePlatformPermission(PLATFORM_PERMISSIONS.BUSINESSES_MANAGE)
  reactivate(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReactivateDto,
  ): Promise<BusinessDto> {
    return this.businessesService.setStatus(id, 'active', {
      userId: user.id,
      reason: dto.note,
    });
  }
}

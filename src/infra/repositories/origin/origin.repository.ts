import { Origin } from "@domain/entities/origin.entity";
import {
  OriginRepository,
  CreateOrUpdateAllOriginProps,
  OriginFindAllToRepositoryParams,
  OriginFindOptionsToRepositoryParams,
  OriginOption,
  type OriginRanking
} from "@domain/repositories/origin.repository";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { USER_WITHOUT_PASSWORD_SELECT } from "../common/selects/user/user.selects";
import { RepositoryToPaginationReturn } from "@domain/entities/common/pagination.entity";
import { TransactionType } from "@domain/entities/transaction.entity";
import { getLastAndCurrentDates } from "@utils/time/get-last-and-current-dates";

export class TypeOrmOriginRepository implements OriginRepository {
  constructor(
    @InjectRepository(Origin)
    private readonly originRepository: Repository<Origin>
  ) {}

  async findAll(
    userId: number,
    { name, skip, take, sortBy, sortOrder }: OriginFindAllToRepositoryParams
  ): Promise<RepositoryToPaginationReturn<Origin>> {
    const queryBuilder = this.originRepository
      .createQueryBuilder("origin")
      .where("origin.user_id = :userId", { userId });

    if (name) {
      queryBuilder.andWhere(
        "(unaccent(lower(origin.name)) ILIKE unaccent(lower(:name)) OR unaccent(lower(origin.description)) ILIKE unaccent(lower(:name)))",
        { name: `%${name}%` }
      );
    }

    const [origins, total] = await queryBuilder
      .skip(skip)
      .take(take)
      .orderBy(`origin.${sortBy}`, sortOrder)
      .getManyAndCount();

    return {
      data: origins,
      total
    };
  }

  async options(
    userId: number,
    { skip, take, sortOrder, search }: OriginFindOptionsToRepositoryParams
  ): Promise<RepositoryToPaginationReturn<OriginOption>> {
    const queryBuilder = this.originRepository
      .createQueryBuilder("origin")
      .select(["origin.id", "origin.name"])
      .where("origin.user_id = :userId", { userId });

    if (search) {
      queryBuilder.andWhere(
        "unaccent(lower(origin.name)) ILIKE unaccent(lower(:search))",
        { search: `%${search}%` }
      );
    }

    const [origins, total] = await queryBuilder
      .skip(skip)
      .take(take)
      .orderBy("name", sortOrder)
      .getManyAndCount();

    return {
      data: origins,
      total
    };
  }

  async findById(id: number): Promise<Origin | null> {
    return this.originRepository.findOne({
      where: { id },
      relations: ["user"],
      select: {
        user: USER_WITHOUT_PASSWORD_SELECT
      }
    });
  }

  async create(
    userId: number,
    { name, description, color, icon }: CreateOrUpdateAllOriginProps
  ): Promise<void> {
    const originInstance = this.originRepository.create({
      name,
      description,
      color,
      icon,
      user: { id: userId },
      createdAt: new Date(),
      updatedAt: new Date()
    });
    await this.originRepository.save(originInstance);
  }

  async update(
    id: number,
    userId: number,
    { name, description, color, icon }: CreateOrUpdateAllOriginProps
  ): Promise<void> {
    await this.originRepository.update(id, {
      name,
      description,
      color,
      icon,
      user: { id: userId },
      updatedAt: new Date()
    });
  }

  async hasTransactions(id: number): Promise<boolean> {
    return this.originRepository
      .createQueryBuilder("origin")
      .innerJoin("origin.transactions", "transaction")
      .where("origin.id = :id", { id })
      .getExists();
  }

  async delete(id: number): Promise<void> {
    await this.originRepository.delete(id);
  }

  async getCurrentMonthTopFiveOrigins(
    userId: number,
    type?: TransactionType
  ): Promise<OriginRanking> {
    const { currentMonthStart, currentMonthEnd } = getLastAndCurrentDates();
    const TOP_FIVE_ORIGINS = 5;

    const query = await this.originRepository
      .createQueryBuilder("origin")
      .innerJoin("origin.user", "user")
      .innerJoin("origin.transactions", "transaction")
      .where("user.id = :userId", { userId })
      .andWhere("transaction.transactionDate >= :start", {
        start: currentMonthStart
      })
      .andWhere("transaction.transactionDate <= :end", {
        end: currentMonthEnd
      });

    if (type) {
      query.andWhere("transaction.type = :type", { type });
    }

    return query
      .groupBy("origin.id")
      .addGroupBy("origin.name")
      .addGroupBy("origin.description")
      .addGroupBy("origin.color")
      .addGroupBy("origin.icon")
      .addGroupBy("transaction.type")
      .orderBy("SUM(transaction.amount)", "DESC")
      .limit(TOP_FIVE_ORIGINS)
      .select([
        "origin.id as id",
        "origin.name as name",
        "origin.description as description",
        "origin.color as color",
        "origin.icon as icon",
        "transaction.type as type",
        "SUM(transaction.amount) as amount"
      ])
      .addSelect(
        `ROW_NUMBER() OVER (ORDER BY SUM(transaction.amount) DESC)`,
        "ranking"
      )
      .getRawMany();
  }
}

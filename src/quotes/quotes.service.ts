import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QuoteStatus } from '../common/enums.js';
import type { CreateQuoteDto } from './dto/create-quote.dto.js';
import type { ListQuotesQueryDto } from './dto/list-quotes-query.dto.js';
import type { UpdateQuoteStatusDto } from './dto/update-quote-status.dto.js';
import { Quote } from './entities/quote.entity.js';

@Injectable()
export class QuotesService {
  constructor(
    @InjectRepository(Quote)
    private readonly quotes: Repository<Quote>,
  ) {}

  async create(dto: CreateQuoteDto): Promise<{ message: string }> {
    await this.quotes.save(
      this.quotes.create({
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        serviceType: dto.serviceType,
        message: dto.message,
        status: QuoteStatus.NEW,
      }),
    );
    return { message: 'Quote submitted successfully' };
  }

  async findAll(query: ListQuotesQueryDto) {
    const queryBuilder = this.quotes.createQueryBuilder('quote');
    if (query.status) {
      queryBuilder.andWhere('quote.status = :status', {
        status: query.status,
      });
    }

    const [data, total] = await queryBuilder
      .orderBy('quote.createdAt', 'DESC')
      .addOrderBy('quote.id', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return {
      data,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  async updateStatus(id: number, dto: UpdateQuoteStatusDto): Promise<Quote> {
    const quote = await this.quotes.findOneBy({ id });
    if (!quote) {
      throw new NotFoundException('Quote not found');
    }
    quote.status = dto.status;
    return this.quotes.save(quote);
  }
}

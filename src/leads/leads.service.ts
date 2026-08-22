import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomUUID } from 'crypto';
import { CreateLeadDto } from './dto/create-lead.dto';
import { Lead } from './lead.entity';
import { LeadDocument, LeadSchemaClass } from './schemas/lead.schema';

const EXCLUDE_MONGO_ID = '-_id';

@Injectable()
export class LeadsService {
  constructor(
    @InjectModel(LeadSchemaClass.name)
    private readonly leadModel: Model<LeadDocument>,
  ) {}

  findAll(): Promise<Lead[]> {
    return this.leadModel
      .find()
      .select(EXCLUDE_MONGO_ID)
      .sort({ createdAt: -1 })
      .lean<Lead[]>()
      .exec();
  }

  async create(dto: CreateLeadDto): Promise<Lead> {
    const lead: Lead = {
      id: `l_${randomUUID()}`,
      customerName: dto.customerName,
      phone: dto.phone,
      productId: dto.productId,
      notes: dto.notes ?? '',
      createdAt: new Date().toISOString(),
    };
    await this.leadModel.create(lead);
    return lead;
  }
}

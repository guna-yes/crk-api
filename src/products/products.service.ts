import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomUUID } from 'crypto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product } from './product.entity';
import { ProductDocument, ProductSchemaClass } from './schemas/product.schema';
import { SEED_PRODUCTS } from './seed-products';

const PUBLIC_PROJECTION = '-_id -imageData -imageMimeType';

@Injectable()
export class ProductsService implements OnModuleInit {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    @InjectModel(ProductSchemaClass.name)
    private readonly productModel: Model<ProductDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    const count = await this.productModel.countDocuments().exec();
    if (count === 0) {
      await this.productModel.insertMany(SEED_PRODUCTS);
      this.logger.log(
        `Seeded ${SEED_PRODUCTS.length} demo products into MongoDB.`,
      );
    }
  }

  findAll(): Promise<Product[]> {
    return this.productModel
      .find()
      .select(PUBLIC_PROJECTION)
      .lean<Product[]>()
      .exec();
  }

  async findOne(id: string): Promise<Product> {
    const product = await this.productModel
      .findOne({ id })
      .select(PUBLIC_PROJECTION)
      .lean<Product>()
      .exec();
    if (!product) {
      throw new NotFoundException(`Product ${id} not found`);
    }
    return product;
  }

  async create(dto: CreateProductDto): Promise<Product> {
    const product: Product = {
      id: `p_${randomUUID()}`,
      name: dto.name,
      category: dto.category,
      wood: dto.wood ?? '',
      finish: dto.finish ?? '',
      price: dto.price,
      stock: dto.stock ?? 0,
      deliveryDays: dto.deliveryDays ?? 0,
      dimensions: dto.dimensions ?? '',
      description: dto.description ?? '',
      color: dto.color ?? '#8b5a2b',
      featured: dto.featured ?? false,
      imageUrl: null,
    };
    await this.productModel.create(product);
    return product;
  }

  async update(id: string, dto: UpdateProductDto): Promise<Product> {
    const updated = await this.productModel
      .findOneAndUpdate({ id }, dto, { new: true })
      .select(PUBLIC_PROJECTION)
      .lean<Product>()
      .exec();
    if (!updated) {
      throw new NotFoundException(`Product ${id} not found`);
    }
    return updated;
  }

  async setImage(
    id: string,
    imageData: Buffer,
    imageMimeType: string,
  ): Promise<Product> {
    const updated = await this.productModel
      .findOneAndUpdate(
        { id },
        { imageUrl: `/api/products/${id}/image`, imageData, imageMimeType },
        { new: true },
      )
      .select(PUBLIC_PROJECTION)
      .lean<Product>()
      .exec();
    if (!updated) {
      throw new NotFoundException(`Product ${id} not found`);
    }
    return updated;
  }

  async getImage(
    id: string,
  ): Promise<{ data: Buffer; mimeType: string } | null> {
    const product = await this.productModel
      .findOne({ id })
      .select('imageData imageMimeType')
      .exec();
    if (!product?.imageData || !product.imageMimeType) {
      return null;
    }
    return { data: product.imageData, mimeType: product.imageMimeType };
  }

  async remove(id: string): Promise<void> {
    const result = await this.productModel.deleteOne({ id }).exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException(`Product ${id} not found`);
    }
  }
}

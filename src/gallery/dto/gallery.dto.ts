import { IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateGalleryItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  caption?: string;
}

export class UpdateGalleryItemDto extends CreateGalleryItemDto {}

export class ReorderGalleryDto {
  @IsArray()
  @IsString({ each: true })
  ids!: string[];
}

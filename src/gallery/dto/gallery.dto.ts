import { IsArray, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const GALLERY_SECTIONS = ['story', 'about', 'work'] as const;

export class CreateGalleryItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  caption?: string;

  @IsOptional()
  @IsIn(GALLERY_SECTIONS)
  section?: (typeof GALLERY_SECTIONS)[number];
}

export class UpdateGalleryItemDto extends CreateGalleryItemDto {}

export class ReorderGalleryDto {
  @IsArray()
  @IsString({ each: true })
  ids!: string[];
}

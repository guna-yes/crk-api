import { Module } from '@nestjs/common';
import { BillcraftController } from './billcraft.controller';

@Module({
  controllers: [BillcraftController],
})
export class BillcraftModule {}

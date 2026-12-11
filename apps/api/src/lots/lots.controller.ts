import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import { Roles } from '../common/auth.decorators';
import { CreateLotDto, ListLotsQuery, UpdateLotDto } from './lots.dto';
import { LotsService } from './lots.service';

class ImportCsvDto {
  @IsString()
  @MaxLength(2_000_000)
  csv: string;
}

@Controller('lots')
export class LotsController {
  constructor(private readonly lots: LotsService) {}

  @Get()
  list(@Query() query: ListLotsQuery) {
    return this.lots.list(query);
  }

  @Get('blocks')
  blocks() {
    return this.lots.blocks();
  }

  @Get('export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="lots.csv"')
  exportCsv() {
    return this.lots.exportCsv();
  }

  @Post('import')
  @Roles('admin')
  @HttpCode(200)
  importCsv(@Body() dto: ImportCsvDto) {
    return this.lots.importCsv(dto.csv);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.lots.get(id);
  }

  @Post()
  @Roles('admin')
  create(@Body() dto: CreateLotDto) {
    return this.lots.create(dto);
  }

  @Patch(':id')
  @Roles('admin')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLotDto) {
    return this.lots.update(id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.lots.remove(id);
  }
}

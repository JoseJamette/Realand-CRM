import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/auth.decorators';
import { CreateOfferDto, ListOffersQuery, PreviewOfferDto } from './offers.dto';
import { OffersService } from './offers.service';

class SetPaidDto {
  @IsBoolean()
  paid: boolean;
}

@Controller('offers')
export class OffersController {
  constructor(private readonly offers: OffersService) {}

  @Get()
  list(@Query() query: ListOffersQuery) {
    return this.offers.list(query);
  }

  /** Computes the payment plan without saving anything (live preview in the offer form). */
  @Post('preview')
  @HttpCode(200)
  preview(@Body() dto: PreviewOfferDto) {
    return this.offers.preview(dto);
  }

  @Post()
  create(@Body() dto: CreateOfferDto, @CurrentUser() user: AuthUser) {
    return this.offers.create(dto, user.id);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.offers.get(id);
  }

  @Post(':id/accept')
  @HttpCode(200)
  accept(@Param('id', ParseUUIDPipe) id: string) {
    return this.offers.transition(id, 'accept');
  }

  @Post(':id/abandon')
  @HttpCode(200)
  abandon(@Param('id', ParseUUIDPipe) id: string) {
    return this.offers.transition(id, 'abandon');
  }

  @Post(':id/reopen')
  @HttpCode(200)
  reopen(@Param('id', ParseUUIDPipe) id: string) {
    return this.offers.transition(id, 'reopen');
  }

  @Put(':id/installments/:installmentId/paid')
  setPaid(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('installmentId', ParseUUIDPipe) installmentId: string,
    @Body() dto: SetPaidDto,
  ) {
    return this.offers.setInstallmentPaid(id, installmentId, dto.paid);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.offers.remove(id);
  }
}

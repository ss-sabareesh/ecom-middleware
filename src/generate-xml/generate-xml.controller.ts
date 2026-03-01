import { Controller, Get, Req, Res } from '@nestjs/common';
import { GenerateXMLService } from './generate-xml.service';
import { Request, Response } from 'express';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController(true)
@Controller('generate-xml')
export class GenerateXMLController {
  constructor(private readonly generateXMLService: GenerateXMLService) {}

  @Get('brand-xml')
  async getBrandXML(@Req() req: Request, @Res() res: Response) {
    const response = await this.generateXMLService.generateBrandKlevuXML();
    res.status(response.statusCode).send(response.data);
  }

  @Get('articles-xml')
  async getArticlesXML(@Req() req: Request, @Res() res: Response) {
    const response = await this.generateXMLService.generateArticlesXML();
    res.status(response.statusCode).send(response.data);
  }
}

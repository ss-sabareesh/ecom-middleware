import { Controller, Get, Req, Res } from '@nestjs/common';
import { BlogXMLService } from './blog-xml.service';
import { Request, Response } from 'express';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController(true)
@Controller('blog-xml')
export class BlogXMLController {
  constructor(private readonly blogXMLService: BlogXMLService) {}

  @Get('get-xml')
  async getBlogXML(@Req() req: Request, @Res() res: Response) {
    const response = await this.blogXMLService.generateBlogXML();
    res.status(response.statusCode).send(response.data);
  }
}

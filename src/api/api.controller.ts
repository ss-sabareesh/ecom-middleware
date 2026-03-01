import { Controller, Get } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController(true)
@Controller('api')
export class ApiController {
    
    @Get('availability')
    findAll(){
        return "Server Working";
    }
}

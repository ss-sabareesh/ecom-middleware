import { Body, Controller, Post } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { CryptoHelpers } from './crypto.helpers';
import { AttributeHelpers } from './attribute.helpers';
@Controller('')
export class UtilsController {
    
    constructor(
        private cryptoHelper:CryptoHelpers,
        private attributeHelper:AttributeHelpers
    ) {}

    @ApiExcludeEndpoint()
    @Post('encrypt')
    async encrypt(@Body() body: any) {
        return this.cryptoHelper.encrypt(body.token, body.isSalting);
    }    

    @ApiExcludeEndpoint()
    @Post('decrypt')
    async decrypt(@Body() body: any) {
        return this.cryptoHelper.decrypt(body.token);
    }

    @ApiExcludeEndpoint()
    @Post('mrn')
    async uniqueId(@Body() body: any) {
        return this.cryptoHelper.uniqueMrn(body.length, body.prefix);
    }
    
    @ApiExcludeEndpoint()
    @Post('customerMessage')
    async customerMessage(@Body() body: any) {
        return this.attributeHelper.constructOrderComments(body);
    }
}
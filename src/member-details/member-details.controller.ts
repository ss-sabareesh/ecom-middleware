import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtGaurd } from '../auth/gaurd/jwt.gaurds';
import { MemberDetailsService } from './member-details.service';
import { GetMemberDto } from './dto/get-memeber.dto';
import { ApiExcludeController, ApiOperation } from '@nestjs/swagger';
@ApiExcludeController(true)
@Controller('member-details')
export class MemberDetailsController {
    constructor(private memberService:MemberDetailsService){}

    @ApiOperation({description: "Create PDP"})
    @Post()
    @UseGuards(JwtGaurd)
    getMemberInformation(@Body() memberDto: GetMemberDto){
        return this.memberService.getMemberInformation(memberDto);
    }      
}

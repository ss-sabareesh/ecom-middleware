import { HeaderAPIKeyStrategy } from 'passport-headerapikey';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth.service';

@Injectable()
export class ApiKeyStrategy extends PassportStrategy(HeaderAPIKeyStrategy, 'api-key') {
  constructor(private authService: AuthService) {
    super({
            header: 'apiKey', 
            prefix: 'QDF-'
        }, true, async (apikey: string, done: any) => this.validate(apikey, done));    
  }

  async validate(incomingApiKey: string, done: (arg0: UnauthorizedException, arg1: boolean) => void): Promise<any>{
    {          
      const checkKey = await this.authService.validateApiKey({apiKey:incomingApiKey});
      if (!checkKey) {
        done(new UnauthorizedException(), null);
      }
      return done(null, true);;
    }
  };  
}

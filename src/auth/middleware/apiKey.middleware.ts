import {HttpStatus, Injectable, NestMiddleware} from '@nestjs/common';
import * as passport from 'passport';

@Injectable()
export class ApiKeyMiddleware implements NestMiddleware {
  async use(req: any, res: any, next: () => void) {
    passport.authenticate('headerapikey', { session: false, failureRedirect:'/api/unauthorized'}, (value: any) => {
        if (value) {
          next();
        } else {
          console.log("UnauthorizedException")
          //("Unauthorized",HttpStatus.ACCEPTED)
          res.status(HttpStatus.UNAUTHORIZED).send({"statusCode":401,"message":"Unauthorized"})
        }
      },
    )(req, res, next);
  }
}

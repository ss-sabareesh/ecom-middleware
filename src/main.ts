import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import * as bodyParser from 'body-parser'; 
import helmet from 'helmet';

async function bootstrap() {
  const app = await NestFactory.create(AppModule,{
    //logger: ['error', 'warn'],
  });

   app.use(
    '/webhook',
    bodyParser.raw({ type: '*/*' })
  );

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    transform: true,
    transformOptions:{
      enableImplicitConversion: true
    }
  }));

  // CYBER SEC FIX: Bug 8400 //
  app.use(helmet());

  if (process.env.NODE_ENV != 'production') {
    const config = new DocumentBuilder()
    .setTitle('QDF Nest JS API\'s')
    .setDescription('Define all API with documentations and params')
    .setVersion('1.0')
    .addBearerAuth({
      type:"http",
      scheme:'bearer',
      bearerFormat:'JWT',
    } ,'access-token')
    .build();
    const document = SwaggerModule.createDocument(app, config);

    const host = process.env.ENV_URL
    const openAPIDocument = {
      ...document,
      servers: [
        {
          url: `${host}`,
        },
      ],
    };

    SwaggerModule.setup('api', app, openAPIDocument,{
      swaggerOptions: { defaultModelsExpandDepth: -1 }
    });    
  }

  await app.listen(3030);
}
bootstrap();


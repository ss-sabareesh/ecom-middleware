# QDF Middleware
The setup is developed to connect with QDF frontend

## Installation
Clone the Repository
```bash
git clone [repoUrl]
```

### Node modules installation
```bash
$ npm install
```

### Table deployments
```bash
$ npx prisma migrate dev
```

### Start the application
```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Port
```bash
::3030
```

## Local URL
Local Setup URL: [http://localhost:3030/](http://localhost:3030/)
Swagger: [http://localhost:3030/api](http://localhost:3030/api)

### Staging URL
TBC

### Production URL
TBC

### Basic [Nest CLI](https://docs.nestjs.com/cli/overview) to know
```bash
# Module Creation
$ nest g module [moduleName] --no-spec

# Controller Creation
$ nest g controller [controllerName] --no-spec

# Service Creation
$ nest g service [serviceName] --no-spec
```
## Technology
Backend: [NestJS](https://docs.nestjs.com/)
Database & ORM: [Postgres (Prisma ORM)](https://docs.nestjs.com/recipes/prisma)
Hashing: [argon2](https://www.npmjs.com/package/argon2)
HTTP client: [axios](https://www.npmjs.com/package/axios)
Authentication: [Passport](https://docs.nestjs.com/recipes/passport), [Passport JWT](https://docs.nestjs.com/recipes/passport)

### Global Error response format
isError: true/false
shortCode: string
message: string
data: {}
error: {}
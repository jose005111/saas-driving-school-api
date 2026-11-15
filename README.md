<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).

## Base de dados local (PostgreSQL 16)

O Docker Compose usa as credenciais, o nome da base e a porta local definidos em `.env.dev`.
Use os scripts abaixo para passar `.env.dev` ao Docker Compose; não é necessário criar um ficheiro `.env`.
Inicie-o a partir da pasta `saas-driving-school-api`:

```bash
npm run db:up
npm run db:status
npm run migration:run
```

`db:up` espera pelo health check, que testa uma consulta SQL na base configurada.
Para parar sem apagar os dados, use `npm run db:down`. O volume `pgdata` é
preservado. Se já existia um volume criado com outro nome de base, o health
check falhará; nesse caso, confirme a base existente antes de alterar ou
remover o volume.

## Fase 1: acesso à plataforma

Configure `JWT_ACCESS_SECRET` com pelo menos 32 caracteres em `.env.dev`.
Para criar o primeiro administrador da plataforma, defina também
`PLATAFORMA_ADMIN_EMAIL` e `PLATAFORMA_ADMIN_SENHA` no mesmo ficheiro e execute:

```bash
npm run seed:plataforma
```

O seed é idempotente e usa `bcrypt`. A senha precisa de pelo menos 8 caracteres,
uma maiúscula e um carácter especial. O login está em `POST /api/v1/auth/login`.
O refresh token é enviado no cookie `rt` e deve ser enviado a
`POST /api/v1/auth/refresh`.

Para criar uma escola e utilizadores fictícios de exemplo em ambiente local,
defina `SEED_EXEMPLO_SENHA` em `.env.dev` com a mesma política de senha e execute:

```bash
npm run seed
```

Para preencher as entidades operacionais com dados relacionados de demonstração,
execute depois `npm run seed:entidades`. `npm run seed:all` executa as duas seeds
na ordem correcta; `npm run db:reset` também as inclui. A seed complementar
cria dados de formação, pessoas, frota, anexos, turmas, aulas, pagamentos,
exames, documentos e notificações na escola `autoescola-exemplo`. Os PDFs de
exemplo são guardados em `STORAGE_LOCAL_DIR` (por omissão `./storage-data`).
Ambas as seeds são idempotentes e recusam execução em produção.

O comando pode ser repetido sem recriar contas nem alterar senhas existentes.
Cria a escola `autoescola-exemplo`, a filial `SEDE`, um utilizador da plataforma
e estes acessos (todos usam `SEED_EXEMPLO_SENHA` na primeira execução):

| Email | Tipo | Perfil |
| --- | --- | --- |
| `admin@plataforma.test` (ou `PLATAFORMA_ADMIN_EMAIL`) | Plataforma | — |
| `admin@autoescola-exemplo.test` | Escola | Administrador |
| `secretaria@autoescola-exemplo.test` | Escola | Secretaria |
| `financeiro@autoescola-exemplo.test` | Escola | Financeiro |
| `instrutor@autoescola-exemplo.test` | Escola | Instrutor |

O utilizador da plataforma usa `PLATAFORMA_ADMIN_SENHA` quando definida (por
omissão usa `SEED_EXEMPLO_SENHA`). A conta de plataforma não pertence a nenhuma
escola e serve para aceder às rotas de administração da plataforma.

As contas novas precisam trocar a senha no primeiro acesso. O seed de exemplo
recusa execução com `NODE_ENV=production`.

Os testes e2e da fase 1 criam e removem uma base PostgreSQL temporária:

```bash
npm run test:e2e -- --runInBand
```

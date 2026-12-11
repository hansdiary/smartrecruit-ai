/**
 * Tests E2E du Module A. Nécessitent PostgreSQL (migré + seedé) et Redis :
 *   docker compose up -d postgres redis && npm run prisma:deploy -w apps/api && npm run prisma:seed -w apps/api
 * Les emails sont capturés en mémoire (MailService remplacé) pour récupérer les liens.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { MailMessage, MailService } from '../src/mail/mail.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupApp } from '../src/setup-app';

describe('Module A — authentification (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const outbox: MailMessage[] = [];
  const unique = Date.now();
  const admin = {
    companyName: `Acme ${unique}`,
    industry: 'Logiciel',
    firstName: 'Ana',
    lastName: 'Rakoto',
    email: `admin-${unique}@e2e.test`,
    password: 'Motdepasse123',
  };

  const tokenFromLastMail = (to: string): string => {
    const mail = [...outbox].reverse().find((m) => m.to === to);
    const match = mail?.text.match(/token=([^\s&]+)/);
    if (!match) throw new Error(`Aucun lien reçu pour ${to}`);
    return decodeURIComponent(match[1]);
  };
  const refreshCookie = (res: request.Response): string => {
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    const cookie = cookies.find((c) => c.startsWith('sr_refresh='));
    if (!cookie) throw new Error('Cookie de refresh absent');
    return cookie.split(';')[0];
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({ send: async (m: MailMessage) => (outbox.push(m), true) })
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { name: admin.companyName } });
    await prisma.user.deleteMany({ where: { email: { endsWith: '@e2e.test' } } });
    await app.close();
  });

  it('valide les données d’inscription', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register/company')
      .send({ ...admin, password: 'court' })
      .expect(400);
  });

  it('inscrit une entreprise avec son abonnement d’essai', async () => {
    await request(app.getHttpServer()).post('/api/auth/register/company').send(admin).expect(201);
    const org = await prisma.organization.findFirstOrThrow({
      where: { name: admin.companyName },
      include: { subscriptions: { include: { plan: true } }, members: { include: { role: true } } },
    });
    expect(org.subscriptions[0]).toMatchObject({ status: 'TRIALING', plan: { code: 'STARTER' } });
    expect(org.members[0].role.key).toBe('COMPANY_ADMIN');
  });

  it('refuse un email déjà utilisé', async () => {
    await request(app.getHttpServer()).post('/api/auth/register/company').send(admin).expect(409);
  });

  it('bloque la connexion tant que l’email n’est pas vérifié', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: admin.email, password: admin.password })
      .expect(403);
    expect(res.body.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('vérifie l’email puis connecte, rafraîchit et déconnecte', async () => {
    const server = app.getHttpServer();
    await request(server).post('/api/auth/verify-email').send({ token: tokenFromLastMail(admin.email) }).expect(200);

    const login = await request(server)
      .post('/api/auth/login')
      .send({ email: admin.email, password: admin.password })
      .expect(200);
    expect(login.body.user).toMatchObject({ role: 'COMPANY_ADMIN', organization: { name: admin.companyName } });
    expect(login.body).not.toHaveProperty('refreshToken');
    const firstCookie = refreshCookie(login);

    await request(server).get('/api/auth/me').set('Authorization', `Bearer ${login.body.accessToken}`).expect(200);
    await request(server).get('/api/auth/me').expect(401);

    const refreshed = await request(server).post('/api/auth/refresh').set('Cookie', firstCookie).expect(200);
    const secondCookie = refreshCookie(refreshed);
    expect(secondCookie).not.toBe(firstCookie);

    await request(server)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
      .expect(204);
    // Le jeton d'accès de la session révoquée est refusé immédiatement.
    await request(server).get('/api/auth/me').set('Authorization', `Bearer ${refreshed.body.accessToken}`).expect(401);
    await request(server).post('/api/auth/refresh').set('Cookie', secondCookie).expect(401);
  });

  it('réinitialise le mot de passe et révoque les sessions', async () => {
    const server = app.getHttpServer();
    const login = await request(server)
      .post('/api/auth/login')
      .send({ email: admin.email, password: admin.password })
      .expect(200);

    await request(server).post('/api/auth/forgot-password').send({ email: admin.email }).expect(200);
    await request(server)
      .post('/api/auth/reset-password')
      .send({ token: tokenFromLastMail(admin.email), password: 'NouveauMdp456' })
      .expect(200);

    await request(server).get('/api/auth/me').set('Authorization', `Bearer ${login.body.accessToken}`).expect(401);
    await request(server).post('/api/auth/login').send({ email: admin.email, password: admin.password }).expect(401);
    await request(server).post('/api/auth/login').send({ email: admin.email, password: 'NouveauMdp456' }).expect(200);
  });

  it('répond de la même façon pour un email inconnu (anti-énumération)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/forgot-password')
      .send({ email: `inconnu-${unique}@e2e.test` })
      .expect(200);
    expect(res.body.message).toContain('Si un compte correspond');
  });

  it('applique le RBAC : un candidat n’obtient aucune permission recruteur', async () => {
    const server = app.getHttpServer();
    const candidate = { firstName: 'Lova', lastName: 'Rabe', email: `candidat-${unique}@e2e.test`, password: 'Candidat12345' };
    await request(server).post('/api/auth/register/candidate').send(candidate).expect(201);
    await request(server).post('/api/auth/verify-email').send({ token: tokenFromLastMail(candidate.email) }).expect(200);
    const login = await request(server).post('/api/auth/login').send(candidate).expect(200);

    expect(login.body.user).toMatchObject({ role: 'CANDIDATE', organization: null });
    expect(login.body.user.permissions).not.toContain('jobs:create');
    const history = await request(server)
      .get('/api/auth/login-history')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(history.body.items[0].result).toBe('SUCCESS');
  });
});

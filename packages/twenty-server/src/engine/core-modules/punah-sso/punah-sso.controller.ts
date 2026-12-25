import {
  Controller,
  Get,
  Logger,
  NotFoundException,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';

import { type Request, type Response } from 'express';

import { LoginTokenService } from 'src/engine/core-modules/auth/token/services/login-token.service';
import { PunahPlatformClientService } from 'src/engine/core-modules/punah-sso/punah-platform-client.service';
import { PunahSsoService } from 'src/engine/core-modules/punah-sso/punah-sso.service';
import { AuthProviderEnum } from 'src/engine/core-modules/workspace/types/workspace.type';
import { NoPermissionGuard } from 'src/engine/guards/no-permission.guard';
import { PublicEndpointGuard } from 'src/engine/guards/public-endpoint.guard';

@Controller('auth')
export class PunahSsoController {
  private readonly logger = new Logger(PunahSsoController.name);

  constructor(
    private readonly punahPlatformClient: PunahPlatformClientService,
    private readonly punahSsoService: PunahSsoService,
    private readonly loginTokenService: LoginTokenService,
  ) {}

  private buildOriginFromRequest(req: Request, host: string): string {
    const rawHostWithPort = Array.isArray(req.headers['x-forwarded-host'])
      ? req.headers['x-forwarded-host'][0]
      : (req.headers['x-forwarded-host'] ?? req.headers.host ?? host);
    const cleanHostWithPort = (rawHostWithPort ?? host).split(',')[0].trim();
    const isLocal =
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host === '127.0.0.1';
    const rawProto = Array.isArray(req.headers['x-forwarded-proto'])
      ? req.headers['x-forwarded-proto'][0]
      : req.headers['x-forwarded-proto'];
    const candidateProto = rawProto?.split(',')[0].trim().toLowerCase();
    const proto =
      candidateProto === 'http' || candidateProto === 'https'
        ? candidateProto
        : isLocal
          ? 'http'
          : 'https';

    return `${proto}://${cleanHostWithPort}`;
  }

  @Get('callback')
  @UseGuards(PublicEndpointGuard, NoPermissionGuard)
  async handlePunahCallback(
    @Query('code') code: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');

    const requestHost = this.punahPlatformClient.extractRequestHost(req);

    if (!requestHost) {
      return res.status(400).send('Missing Host header');
    }

    if (!code) {
      const hostInfo = await this.punahPlatformClient.resolveHost(requestHost);

      if (hostInfo.ok) {
        return res.redirect(
          302,
          `${hostInfo.appPortalOrigin}/sso/authorize?app=crm`,
        );
      }

      return res.status(404).send('Unknown CRM domain');
    }

    const exchanged = await this.punahPlatformClient.exchangeCode(
      code,
      requestHost,
    );

    if (!exchanged.ok) {
      this.logger.warn(
        `Punah SSO code exchange rejected for host=${requestHost}: ${exchanged.error}`,
      );

      const hostInfo = await this.punahPlatformClient.resolveHost(requestHost);

      if (hostInfo.ok) {
        return res.redirect(302, `${hostInfo.appsHomeUrl}?denied=crm`);
      }

      return res.status(401).send(exchanged.error);
    }

    try {
      const { user, workspace } =
        await this.punahSsoService.provisionOrFetchOwnerWorkspace(
          exchanged.session,
          requestHost,
        );

      const loginToken = await this.loginTokenService.generateLoginToken(
        user.email,
        workspace.id,
        AuthProviderEnum.SSO,
      );

      const origin = this.buildOriginFromRequest(req, requestHost);
      const verifyUrl = new URL('/verify', origin);

      verifyUrl.searchParams.set('loginToken', loginToken.token);

      if (
        exchanged.returnTo &&
        exchanged.returnTo.startsWith('/') &&
        !exchanged.returnTo.startsWith('//') &&
        exchanged.returnTo !== '/'
      ) {
        verifyUrl.searchParams.set('returnToPath', exchanged.returnTo);
      }

      return res.redirect(302, verifyUrl.toString());
    } catch (error) {
      this.logger.error(
        `Punah SSO workspace provisioning failed for host=${requestHost}: ${error instanceof Error ? error.message : String(error)}`,
      );

      return res.redirect(302, `${exchanged.appsHomeUrl}?denied=crm`);
    }
  }

  @Get('punah/launch')
  @UseGuards(PublicEndpointGuard, NoPermissionGuard)
  async launchFromPunah(@Req() req: Request, @Res() res: Response) {
    res.setHeader('Cache-Control', 'private, no-store');

    const requestHost = this.punahPlatformClient.extractRequestHost(req);
    const hostInfo = await this.punahPlatformClient.resolveHost(requestHost);

    if (!hostInfo.ok) {
      throw new NotFoundException('Host not registered');
    }

    return res.redirect(
      302,
      `${hostInfo.appPortalOrigin}/sso/authorize?app=crm`,
    );
  }

  @Get('punah/host-branding')
  @UseGuards(PublicEndpointGuard, NoPermissionGuard)
  async getHostBranding(@Req() req: Request, @Res() res: Response) {
    res.setHeader('Cache-Control', 'private, max-age=60');

    const requestHost = this.punahPlatformClient.extractRequestHost(req);
    const hostInfo = await this.punahPlatformClient.resolveHost(requestHost);

    if (!hostInfo.ok) {
      throw new NotFoundException('Host not registered');
    }

    return res.json({
      partnerName: hostInfo.partnerName,
      appsHomeUrl: hostInfo.appsHomeUrl,
      launchUrl: '/auth/punah/launch',
    });
  }
}

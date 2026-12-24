import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { msg } from '@lingui/core/macro';
import { Repository } from 'typeorm';

import {
  AuthException,
  AuthExceptionCode,
} from 'src/engine/core-modules/auth/auth.exception';
import {
  PunahPlatformClientService,
  type PunahResolvedHost,
} from 'src/engine/core-modules/punah-sso/punah-platform-client.service';
import { UserEntity } from 'src/engine/core-modules/user/user.entity';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';

type WorkspacePunahFields = Pick<
  WorkspaceEntity,
  'id' | 'punahPartnerId' | 'punahOwnerUserId'
>;

type UserPunahFields = Pick<
  UserEntity,
  'id' | 'punahUserId' | 'punahCredentialVersion'
>;

@Injectable()
export class PunahEntitlementService {
  constructor(
    private readonly punahPlatformClient: PunahPlatformClientService,
    @InjectRepository(WorkspaceEntity)
    private readonly workspaceRepository: Repository<WorkspaceEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {}

  isSharedHostMode(): boolean {
    return this.punahPlatformClient.isSharedHostMode();
  }

  async resolveActiveHostOrThrow(
    requestHost: string,
  ): Promise<Extract<PunahResolvedHost, { ok: true }>> {
    const resolved = await this.punahPlatformClient.resolveHost(requestHost);

    if (!resolved.ok) {
      throw new AuthException(
        'Host is not registered for CRM access',
        AuthExceptionCode.FORBIDDEN_EXCEPTION,
        {
          userFriendlyMessage: msg`This domain is not authorized for CRM access.`,
        },
      );
    }

    return resolved;
  }

  async assertWorkspaceMatchesHost(
    workspace: WorkspacePunahFields,
    requestHost: string,
  ): Promise<Extract<PunahResolvedHost, { ok: true }>> {
    const hostInfo = await this.resolveActiveHostOrThrow(requestHost);

    if (
      !workspace.punahPartnerId ||
      workspace.punahPartnerId !== hostInfo.partnerId
    ) {
      throw new AuthException(
        'Workspace does not belong to this domain tenant',
        AuthExceptionCode.FORBIDDEN_EXCEPTION,
        {
          userFriendlyMessage: msg`This workspace is not available on this domain.`,
        },
      );
    }

    return hostInfo;
  }

  async enforceWorkspaceEntitlement(params: {
    workspace: WorkspacePunahFields;
    user?: UserPunahFields | null;
    requestHost: string;
  }): Promise<void> {
    if (!this.isSharedHostMode()) {
      return;
    }

    const { workspace, user, requestHost } = params;

    if (!workspace.punahPartnerId || !workspace.punahOwnerUserId) {
      throw new AuthException(
        'Workspace is not linked to a Punah tenant',
        AuthExceptionCode.FORBIDDEN_EXCEPTION,
        {
          userFriendlyMessage: msg`This workspace is not linked to an active account.`,
        },
      );
    }

    await this.assertWorkspaceMatchesHost(workspace, requestHost);

    const isOwner =
      Boolean(user?.punahUserId) &&
      user?.punahUserId === workspace.punahOwnerUserId;

    const result = isOwner
      ? await this.punahPlatformClient.verifyEntitlement({
          mode: 'user',
          userId: workspace.punahOwnerUserId,
          credentialVersion: user?.punahCredentialVersion ?? 1,
          requestHost,
        })
      : await this.punahPlatformClient.verifyEntitlement({
          mode: 'workspace_owner',
          userId: workspace.punahOwnerUserId,
          requestHost,
        });

    if (!result.entitled) {
      throw new AuthException(
        `Punah CRM entitlement denied (${result.reason})`,
        AuthExceptionCode.UNAUTHENTICATED,
        {
          userFriendlyMessage: msg`Your CRM subscription or account access is no longer active.`,
        },
      );
    }
  }

  async enforceRefreshEntitlement(params: {
    workspaceId?: string | null;
    userId: string;
    requestHost: string;
  }): Promise<void> {
    if (!this.isSharedHostMode()) {
      return;
    }

    if (!params.workspaceId) {
      await this.resolveActiveHostOrThrow(params.requestHost);

      return;
    }

    const workspace = await this.workspaceRepository.findOne({
      where: { id: params.workspaceId },
    });

    if (!workspace) {
      throw new AuthException(
        'Workspace not found',
        AuthExceptionCode.WORKSPACE_NOT_FOUND,
      );
    }

    const user = await this.userRepository.findOne({
      where: { id: params.userId },
    });

    await this.enforceWorkspaceEntitlement({
      workspace,
      user,
      requestHost: params.requestHost,
    });
  }

  async assertWorkspaceOwnerEntitledForHost(
    workspace: WorkspacePunahFields,
    requestHost: string,
  ): Promise<void> {
    if (!this.isSharedHostMode()) {
      return;
    }

    await this.enforceWorkspaceEntitlement({
      workspace,
      user: null,
      requestHost,
    });
  }

  async filterWorkspacesForHost<T extends { workspace: WorkspaceEntity }>(
    items: T[],
    requestHost: string,
  ): Promise<T[]> {
    if (!this.isSharedHostMode()) {
      return items;
    }

    const hostInfo = await this.punahPlatformClient.resolveHost(requestHost);

    if (!hostInfo.ok) {
      return [];
    }

    const matchingHost = items.filter(
      ({ workspace }) => workspace.punahPartnerId === hostInfo.partnerId,
    );

    const allowed: T[] = [];

    for (const item of matchingHost) {
      const ownerId = item.workspace.punahOwnerUserId;

      if (!ownerId) {
        continue;
      }

      const check = await this.punahPlatformClient.verifyEntitlement({
        mode: 'workspace_owner',
        userId: ownerId,
        requestHost,
      });

      if (check.entitled) {
        allowed.push(item);
      }
    }

    return allowed;
  }
}

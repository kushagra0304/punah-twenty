import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';

import { WorkspaceActivationStatus } from 'twenty-shared/workspace';
import { DataSource, type QueryRunner, Repository } from 'typeorm';
import { v4 } from 'uuid';

import { CoreEntityCacheService } from 'src/engine/core-entity-cache/services/core-entity-cache.service';
import { ApplicationService } from 'src/engine/core-modules/application/application.service';
import {
  AuthException,
  AuthExceptionCode,
} from 'src/engine/core-modules/auth/auth.exception';
import { SubdomainManagerService } from 'src/engine/core-modules/domain/subdomain-manager/services/subdomain-manager.service';
import {
  PunahPlatformClientService,
  type PunahSsoSession,
} from 'src/engine/core-modules/punah-sso/punah-platform-client.service';
import { UserWorkspaceEntity } from 'src/engine/core-modules/user-workspace/user-workspace.entity';
import { UserWorkspaceService } from 'src/engine/core-modules/user-workspace/user-workspace.service';
import { UserEntity } from 'src/engine/core-modules/user/user.entity';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { WorkspaceCacheService } from 'src/engine/workspace-cache/services/workspace-cache.service';

@Injectable()
// oxlint-disable-next-line twenty/inject-workspace-repository
export class PunahSsoService {
  private readonly logger = new Logger(PunahSsoService.name);

  constructor(
    private readonly punahPlatformClient: PunahPlatformClientService,
    @InjectRepository(WorkspaceEntity)
    private readonly workspaceRepository: Repository<WorkspaceEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    private readonly subdomainManagerService: SubdomainManagerService,
    private readonly applicationService: ApplicationService,
    private readonly userWorkspaceService: UserWorkspaceService,
    private readonly workspaceCacheService: WorkspaceCacheService,
    private readonly coreEntityCacheService: CoreEntityCacheService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async provisionOrFetchOwnerWorkspace(
    session: PunahSsoSession,
    requestHost: string,
  ): Promise<{ user: UserEntity; workspace: WorkspaceEntity }> {
    const cleanHost = this.punahPlatformClient.normalizeHost(requestHost);
    const email = session.email.trim().toLowerCase();

    let existingUser = await this.userRepository.findOne({
      where: { punahUserId: session.userId },
    });

    if (!existingUser) {
      const userByEmail = await this.userRepository.findOne({
        where: { email },
      });

      if (userByEmail) {
        if (
          userByEmail.punahUserId &&
          userByEmail.punahUserId !== session.userId
        ) {
          throw new AuthException(
            'Email is already linked to a different Punah account',
            AuthExceptionCode.FORBIDDEN_EXCEPTION,
          );
        }

        const existingMemberships = await this.dataSource
          .getRepository(UserWorkspaceEntity)
          .find({
            where: { userId: userByEmail.id },
            relations: ['workspace'],
          });

        const hasForeignWorkspace = existingMemberships.some(
          ({ workspace }) =>
            !workspace ||
            workspace.punahPartnerId !== session.partnerId ||
            (Boolean(workspace.punahOwnerUserId) &&
              workspace.punahOwnerUserId !== session.userId),
        );

        if (hasForeignWorkspace) {
          throw new AuthException(
            'Email is already associated with another CRM workspace',
            AuthExceptionCode.FORBIDDEN_EXCEPTION,
          );
        }

        existingUser = userByEmail;
      }
    }

    if (existingUser) {
      let dirty = false;

      if (existingUser.punahUserId !== session.userId) {
        existingUser.punahUserId = session.userId;
        dirty = true;
      }
      if (existingUser.punahCredentialVersion !== session.credentialVersion) {
        existingUser.punahCredentialVersion = session.credentialVersion;
        dirty = true;
      }
      if (!existingUser.isEmailVerified) {
        existingUser.isEmailVerified = true;
        dirty = true;
      }
      if (!existingUser.firstName && session.firstName) {
        existingUser.firstName = session.firstName;
        dirty = true;
      }
      if (!existingUser.lastName && session.lastName) {
        existingUser.lastName = session.lastName;
        dirty = true;
      }
      if (existingUser.email !== email) {
        existingUser.email = email;
        dirty = true;
      }

      if (dirty) {
        existingUser = await this.userRepository.save(existingUser);
        await this.coreEntityCacheService.invalidate('user', existingUser.id);
      }
    }

    const existingWorkspace = await this.workspaceRepository.findOne({
      where: { punahOwnerUserId: session.userId },
    });

    if (existingWorkspace) {
      if (existingWorkspace.punahPartnerId !== session.partnerId) {
        throw new AuthException(
          'Workspace partner mismatch',
          AuthExceptionCode.FORBIDDEN_EXCEPTION,
        );
      }

      let workspace = existingWorkspace;

      if (workspace.punahHostDomain !== cleanHost) {
        workspace.punahHostDomain = cleanHost;
        workspace = await this.workspaceRepository.save(workspace);
        await this.coreEntityCacheService.invalidate(
          'workspaceEntity',
          workspace.id,
        );
      }

      if (!existingUser) {
        existingUser = await this.userRepository.save(
          this.userRepository.create({
            email,
            firstName: session.firstName || '',
            lastName: session.lastName || '',
            isEmailVerified: true,
            canImpersonate: false,
            canAccessFullAdminPanel: false,
            locale: 'en',
            punahUserId: session.userId,
            punahCredentialVersion: session.credentialVersion,
          }),
        );
      }

      const membershipExists =
        await this.userWorkspaceService.checkUserWorkspaceExists(
          existingUser.id,
          workspace.id,
        );

      if (!membershipExists) {
        await this.userWorkspaceService.addUserToWorkspaceIfUserNotInWorkspace(
          existingUser,
          workspace,
        );
      }

      return { user: existingUser, workspace };
    }

    // First-time launch for this Business Owner: provision a dedicated isolated workspace
    const workspaceId = v4();
    const workspaceCustomApplicationId = v4();
    const subdomain = await this.subdomainManagerService.generateSubdomain({});

    try {
      const { user, workspace } = await this.dataSource.transaction(
        async (entityManager) => {
          const queryRunner = entityManager.queryRunner as QueryRunner;

          const workspaceToCreate = this.workspaceRepository.create({
            id: workspaceId,
            subdomain,
            workspaceCustomApplicationId,
            displayName: '',
            inviteHash: v4(),
            activationStatus: WorkspaceActivationStatus.PENDING_CREATION,
            isGoogleAuthEnabled: false,
            isMicrosoftAuthEnabled: false,
            isPasswordAuthEnabled: true,
            isPublicInviteLinkEnabled: true,
            punahPartnerId: session.partnerId,
            punahOwnerUserId: session.userId,
            punahHostDomain: cleanHost,
          });

          const savedWorkspace = await queryRunner.manager.save(
            WorkspaceEntity,
            workspaceToCreate,
          );

          const customApplication =
            await this.applicationService.createWorkspaceCustomApplication(
              {
                workspaceId,
                applicationId: workspaceCustomApplicationId,
              },
              queryRunner,
            );

          const isExistingUser = Boolean(existingUser);
          const savedUser = existingUser
            ? existingUser
            : await queryRunner.manager.save(
                UserEntity,
                this.userRepository.create({
                  email,
                  firstName: session.firstName || '',
                  lastName: session.lastName || '',
                  isEmailVerified: true,
                  canImpersonate: false,
                  canAccessFullAdminPanel: false,
                  locale: 'en',
                  punahUserId: session.userId,
                  punahCredentialVersion: session.credentialVersion,
                }),
              );

          await this.userWorkspaceService.create(
            {
              userId: savedUser.id,
              workspaceId: savedWorkspace.id,
              isExistingUser,
              applicationUniversalIdentifier:
                customApplication.universalIdentifier,
            },
            queryRunner,
          );

          return { user: savedUser, workspace: savedWorkspace };
        },
      );

      this.logger.log(
        `Provisioned Punah CRM workspace=${workspace.id} partner=${session.partnerId} owner=${session.userId} host=${cleanHost}`,
      );

      await this.workspaceCacheService.invalidateAndRecompute(workspaceId, [
        'flatApplicationMaps',
      ]);
      await this.coreEntityCacheService.invalidate(
        'workspaceEntity',
        workspaceId,
      );

      return { user, workspace };
    } catch (error) {
      const pgCode =
        (error as { code?: string; driverError?: { code?: string } })?.code ??
        (error as { driverError?: { code?: string } })?.driverError?.code;
      const constraint =
        (error as { constraint?: string; driverError?: { constraint?: string } })
          ?.constraint ??
        (error as { driverError?: { constraint?: string } })?.driverError
          ?.constraint;

      if (
        pgCode === '23505' &&
        (!constraint || constraint.includes('UQ_WORKSPACE_PUNAH_OWNER_USER_ID'))
      ) {
        const racedWorkspace = await this.workspaceRepository.findOne({
          where: { punahOwnerUserId: session.userId },
        });
        const racedUser = await this.userRepository.findOne({
          where: { punahUserId: session.userId },
        });

        if (racedWorkspace && racedUser) {
          if (racedWorkspace.punahPartnerId !== session.partnerId) {
            throw new AuthException(
              'Workspace partner mismatch',
              AuthExceptionCode.FORBIDDEN_EXCEPTION,
            );
          }

          return { user: racedUser, workspace: racedWorkspace };
        }
      }

      throw error;
    }
  }
}

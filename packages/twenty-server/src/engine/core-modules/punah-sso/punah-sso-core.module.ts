import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { CacheStorageModule } from 'src/engine/core-modules/cache-storage/cache-storage.module';
import { PunahEntitlementService } from 'src/engine/core-modules/punah-sso/punah-entitlement.service';
import { PunahPlatformClientService } from 'src/engine/core-modules/punah-sso/punah-platform-client.service';
import { UserEntity } from 'src/engine/core-modules/user/user.entity';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';

@Global()
@Module({
  imports: [
    CacheStorageModule,
    TypeOrmModule.forFeature([WorkspaceEntity, UserEntity]),
  ],
  providers: [PunahPlatformClientService, PunahEntitlementService],
  exports: [PunahPlatformClientService, PunahEntitlementService],
})
export class PunahSsoCoreModule {}

#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { OoglopSiteCodePipeline } from '../lib/front_end_code/ooglop_site_code_pipeline';
import { MusicBackendStack } from '../lib/music/music_backend_stack';
import { SiteHostingStack } from '../lib/site/site_hosting_stack';
import {
  EXISTING_DISTRIBUTION_DOMAIN_NAME,
  EXISTING_DISTRIBUTION_ID,
  SITE_BUCKET_NAME,
  SITE_CREATE_HOSTED_ZONE,
  SITE_DOMAIN,
} from '../lib/site/site_config';

const app = new cdk.App();
new OoglopSiteCodePipeline(app, 'OoglopSiteCodePipeline');
new MusicBackendStack(app, 'OoglopMusicBackend', { siteDomain: SITE_DOMAIN });

new SiteHostingStack(app, 'OoglopSiteHosting', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: 'us-east-1',
  },
  domainName: SITE_DOMAIN,
  siteBucketName: SITE_BUCKET_NAME,
  createHostedZone: SITE_CREATE_HOSTED_ZONE,
  existingDistributionId: EXISTING_DISTRIBUTION_ID,
  existingDistributionDomainName: EXISTING_DISTRIBUTION_DOMAIN_NAME,
});

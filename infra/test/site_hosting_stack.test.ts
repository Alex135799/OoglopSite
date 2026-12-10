import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { SiteHostingStack } from '../lib/site/site_hosting_stack';

describe('SiteHostingStack', () => {
  it('can manage a new zone while reusing an existing CloudFront distribution', () => {
    const app = new cdk.App();
    const stack = new SiteHostingStack(app, 'TestSite', {
      domainName: 'alexander-lasiuk.com',
      siteBucketName: 'ooglop-site-root-site-s3-bucket',
      createHostedZone: true,
      existingDistributionId: 'E1234567890ABC',
      existingDistributionDomainName: 'd111111abcdef8.cloudfront.net',
    });
    const template = Template.fromStack(stack);

    template.resourceCountIs('AWS::CloudFront::Distribution', 0);
    template.resourceCountIs('AWS::Route53::HostedZone', 1);
    template.resourceCountIs('AWS::Route53::RecordSet', 2);
    template.hasOutput('HostedZoneId', {});
  });
});

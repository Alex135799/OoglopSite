import * as cdk from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';

export interface SiteHostingStackProps extends cdk.StackProps {
  domainName: string;
  siteBucketName: string;
  hostedZoneId?: string;
  createHostedZone?: boolean;
  /** Existing zone used only to validate the ACM certificate before a new zone's NS is live. */
  validationZoneId?: string;
  /** Import an existing us-east-1 ACM certificate instead of creating one. */
  certificateArn?: string;
  /** Reuse an existing CloudFront distribution instead of creating a new one. */
  existingDistributionId?: string;
  /** Required with existingDistributionId; e.g. dxxxx.cloudfront.net. */
  existingDistributionDomainName?: string;
}

/**
 * HTTPS hosting for the built SPA.
 *
 * If `existingDistributionId` is set, this stack references the distribution
 * owned by OoglopSiteCodePipeline and manages the hosted zone, DNS records,
 * and SSM parameters. Otherwise it can create a standalone distribution.
 */
export class SiteHostingStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: SiteHostingStackProps) {
    super(scope, id, props);

    const zone = props.createHostedZone
      ? new route53.PublicHostedZone(this, 'SiteHostedZone', {
          zoneName: props.domainName,
        })
      : props.hostedZoneId
        ? route53.HostedZone.fromHostedZoneAttributes(this, 'SiteHostedZone', {
            hostedZoneId: props.hostedZoneId,
            zoneName: props.domainName,
          })
        : route53.HostedZone.fromLookup(this, 'SiteHostedZone', {
            domainName: props.domainName,
          });

    const existingDistribution = props.existingDistributionId
      ? cloudfront.Distribution.fromDistributionAttributes(this, 'ExistingSiteDistribution', {
          distributionId: props.existingDistributionId,
          domainName:
            props.existingDistributionDomainName ??
            (() => {
              throw new Error(
                'existingDistributionDomainName is required when existingDistributionId is provided.',
              );
            })(),
        })
      : null;

    let distribution: cloudfront.IDistribution;
    if (existingDistribution) {
      distribution = existingDistribution;
    } else {
      const validationZone = props.validationZoneId
        ? route53.HostedZone.fromHostedZoneAttributes(this, 'CertificateValidationZone', {
            hostedZoneId: props.validationZoneId,
            zoneName: props.domainName,
          })
        : zone;

      const certificate = props.certificateArn
        ? acm.Certificate.fromCertificateArn(this, 'SiteCertificate', props.certificateArn)
        : new acm.Certificate(this, 'SiteCertificate', {
            domainName: props.domainName,
            validation: acm.CertificateValidation.fromDns(validationZone),
          });

      const bucket = s3.Bucket.fromBucketName(this, 'SiteBucket', props.siteBucketName);
      const origin = origins.S3BucketOrigin.withOriginAccessControl(bucket);

      distribution = new cloudfront.Distribution(this, 'SiteDistribution', {
        defaultRootObject: 'index.html',
        domainNames: [props.domainName],
        certificate,
        minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
        defaultBehavior: {
          origin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        },
        errorResponses: [
          {
            httpStatus: 403,
            responseHttpStatus: 200,
            responsePagePath: '/index.html',
            ttl: cdk.Duration.seconds(0),
          },
          {
            httpStatus: 404,
            responseHttpStatus: 200,
            responsePagePath: '/index.html',
            ttl: cdk.Duration.seconds(0),
          },
        ],
      });

      new s3.CfnBucketPolicy(this, 'SiteBucketPolicy', {
        bucket: bucket.bucketName,
        policyDocument: {
          Version: '2012-10-17',
          Statement: [
            {
              Effect: 'Allow',
              Principal: { Service: 'cloudfront.amazonaws.com' },
              Action: 's3:GetObject',
              Resource: `arn:aws:s3:::${bucket.bucketName}/*`,
              Condition: {
                StringEquals: {
                  'AWS:SourceArn': distribution.distributionArn,
                },
              },
            },
          ],
        },
      });
    }

    new route53.ARecord(this, 'SiteAliasA', {
      zone,
      recordName: props.domainName,
      target: route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution)),
    });
    new route53.AaaaRecord(this, 'SiteAliasAaaa', {
      zone,
      recordName: props.domainName,
      target: route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution)),
    });

    new ssm.StringParameter(this, 'SiteDistributionIdParam', {
      parameterName: '/ooglop/site/cloudfrontDistributionId',
      stringValue: distribution.distributionId,
    });
    new ssm.StringParameter(this, 'SiteDomainParam', {
      parameterName: '/ooglop/site/domain',
      stringValue: props.domainName,
    });

    new cdk.CfnOutput(this, 'SiteUrl', { value: `https://${props.domainName}` });
    new cdk.CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
    new cdk.CfnOutput(this, 'HostedZoneId', { value: zone.hostedZoneId });
    if (zone.hostedZoneNameServers) {
      new cdk.CfnOutput(this, 'NameServers', {
        value: cdk.Fn.join(', ', zone.hostedZoneNameServers),
        description: 'Set these as the registrar nameservers when taking over the new zone.',
      });
    }
  }
}

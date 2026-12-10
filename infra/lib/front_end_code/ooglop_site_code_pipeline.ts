import * as cdk from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as codeconnections from 'aws-cdk-lib/aws-codeconnections';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as pipe from 'aws-cdk-lib/aws-codepipeline';
import { Construct } from 'constructs';
import OoglopSiteCodepipelinePolicy from '../policies/pipeline_policy';
import OoglopSiteCodebuildPolicy from '../policies/build_policy';
import OoglopSiteS3SSESSLPolicies from '../policies/s3_sse_ssl_policies';
import OoglopSiteS3PublicReadPolicy from '../policies/s3_public_read_policy';
import actions from '../pipeline_actions/ooglop_site_pipeline_actions';
import {
  EXISTING_DISTRIBUTION_COMMENT,
  EXISTING_DISTRIBUTION_ORIGIN_DOMAIN,
  SITE_DOMAIN,
  SITE_HOSTED_ZONE_ID,
} from '../site/site_config';

export class OoglopSiteCodePipeline extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // The distribution and certificate live here so a normal deploy keeps them.
    const siteCertificate = new acm.CfnCertificate(this, 'SiteCertificate', {
      domainName: SITE_DOMAIN,
      subjectAlternativeNames: [`*.${SITE_DOMAIN}`],
      validationMethod: 'DNS',
      domainValidationOptions: [
        {
          domainName: SITE_DOMAIN,
          hostedZoneId: SITE_HOSTED_ZONE_ID,
        },
      ],
    });
    siteCertificate.overrideLogicalId('OoglopSiteSSLCert0AE1F502');

    const siteDistribution = new cloudfront.CfnDistribution(this, 'SiteDistribution', {
      distributionConfig: {
        aliases: [SITE_DOMAIN, `*.${SITE_DOMAIN}`],
        comment: EXISTING_DISTRIBUTION_COMMENT,
        customErrorResponses: [
          {
            errorCachingMinTtl: 60,
            errorCode: 404,
            responseCode: 200,
            responsePagePath: '/index.html',
          },
        ],
        defaultCacheBehavior: {
          allowedMethods: ['GET', 'HEAD'],
          cachedMethods: ['GET', 'HEAD'],
          compress: false,
          defaultTtl: 86400,
          forwardedValues: {
            cookies: { forward: 'none' },
            queryString: false,
          },
          maxTtl: 31536000,
          minTtl: 0,
          targetOriginId: 'origin1',
          viewerProtocolPolicy: 'redirect-to-https',
        },
        defaultRootObject: 'index.html',
        enabled: true,
        httpVersion: 'http2',
        ipv6Enabled: true,
        origins: [
          {
            connectionAttempts: 3,
            connectionTimeout: 10,
            domainName: EXISTING_DISTRIBUTION_ORIGIN_DOMAIN,
            id: 'origin1',
            s3OriginConfig: {},
          },
        ],
        priceClass: 'PriceClass_100',
        viewerCertificate: {
          acmCertificateArn: siteCertificate.ref,
          minimumProtocolVersion: 'TLSv1.2_2018',
          sslSupportMethod: 'sni-only',
        },
      },
    });
    siteDistribution.overrideLogicalId('OoglopSiteCloudfrontDistCFDistribution35732651');

    //Define S3 buckets where the website lives
    const OoglopSiteRootSiteS3BucketDef = new s3.Bucket(this, "OoglopSiteRootSiteS3Bucket",
      {
        bucketName: "ooglop-site-root-site-s3-bucket",
        versioned: false,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
        encryption: s3.BucketEncryption.S3_MANAGED,
        accessControl: s3.BucketAccessControl.PUBLIC_READ,
        websiteIndexDocument: "index.html",
        websiteErrorDocument: "index.html"
      }
    );
    OoglopSiteRootSiteS3BucketDef.addToResourcePolicy(OoglopSiteS3PublicReadPolicy(OoglopSiteRootSiteS3BucketDef.bucketArn));

    //Define S3 buckets where the artifacts live
    const OoglopSitePipelineArtifactS3BucketDef = new s3.Bucket(this, "OoglopSitePipelineArtifactS3Bucket",
      {
        bucketName: "ooglop-site-pipeline-artifact-s3-bucket",
        versioned: false,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
        publicReadAccess: false,
        encryption: s3.BucketEncryption.S3_MANAGED,
        accessControl: s3.BucketAccessControl.AUTHENTICATED_READ,
      }
    );
    const OoglopSiteS3SSESSLPoliciesArtifactsBucketDef = OoglopSiteS3SSESSLPolicies(OoglopSitePipelineArtifactS3BucketDef.bucketArn);
    for (var policy of OoglopSiteS3SSESSLPoliciesArtifactsBucketDef) {
      OoglopSitePipelineArtifactS3BucketDef.addToResourcePolicy(policy);
    }

    //Define pipeline role and policies for pipeline:
    const OoglopSiteCodepipelineRoleDef = new iam.Role(this, "OoglopSiteCodepipelineRole",
      {
        description: "This role is used by the pipeline to push the front end code for OoglopSite.",
        roleName: "OoglopSiteCodepipelineRole",
        assumedBy: new iam.ServicePrincipal("codepipeline.amazonaws.com")
      }
    );
    const OoglopSiteCodepipelinePolicyDef = new iam.Policy(this, "OoglopSiteCodepipelinePolicy", OoglopSiteCodepipelinePolicy);
    OoglopSiteCodepipelinePolicyDef.attachToRole(OoglopSiteCodepipelineRoleDef);

    //Define build role and policies for AWS CodeBuild
    const OoglopSiteCodebuildRoleDef = new iam.Role(this, "OoglopSiteCodebuildRole",
      {
        description: "This role is used by the pipeline to push the front end code for OoglopSite.",
        roleName: "OoglopSiteCodebuildRole",
        assumedBy: new iam.CompositePrincipal(
          new iam.ServicePrincipal("codebuild.amazonaws.com"),
          new iam.ArnPrincipal(OoglopSiteCodepipelineRoleDef.roleArn)
        )
      }
    );
    const OoglopSiteCodebuildPolicyDef = new iam.Policy(this, "OoglopSiteCodebuildPolicy", OoglopSiteCodebuildPolicy(OoglopSiteRootSiteS3BucketDef.bucketArn));
    OoglopSiteCodebuildPolicyDef.attachToRole(OoglopSiteCodebuildRoleDef);

    const githubConnection = new codeconnections.CfnConnection(this, 'GitHubConnection', {
      connectionName: 'ooglop-github',
      providerType: 'GitHub',
    });
    githubConnection.applyRemovalPolicy(cdk.RemovalPolicy.RETAIN);
    OoglopSiteCodepipelineRoleDef.addToPolicy(
      new iam.PolicyStatement({
        actions: ['codeconnections:UseConnection'],
        resources: [githubConnection.attrConnectionArn],
      }),
    );
    cdk.Annotations.of(this).addWarning(
      'Authorize the ooglop-github CodeConnection in the AWS console before expecting pipeline builds to run.',
    );

    //Define the actual pipeline:
    new pipe.Pipeline(this, "OoglopSiteFrontEndPipeline",
      {
        pipelineName: "OoglopSiteFrontEndPipeline",
        restartExecutionOnUpdate: false,
        role: OoglopSiteCodepipelineRoleDef,
        artifactBucket: OoglopSitePipelineArtifactS3BucketDef,
        stages: [
          {
            stageName: "Source",
            actions: [
              actions.getSourceAction(githubConnection.attrConnectionArn)
            ]
          },
          {
            stageName: "Build",
            actions: [
              actions.getBuildAction(this, OoglopSiteCodebuildRoleDef, OoglopSiteRootSiteS3BucketDef.bucketName)
            ]
          }
        ]
      }
    );
  }
}

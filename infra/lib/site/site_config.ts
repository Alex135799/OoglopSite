// Account-specific site configuration for the OoglopSite deployment.

export const SITE_DOMAIN = 'alexander-lasiuk.com';
export const SITE_BUCKET_NAME = 'ooglop-site-root-site-s3-bucket';

// The managed hosted zone created by OoglopSiteHosting.
export const SITE_CREATE_HOSTED_ZONE = true;
export const SITE_HOSTED_ZONE_ID = 'Z03920312PAB227ZLMUHW';

// The distribution is managed by OoglopSiteCodePipeline; this config is
// used by OoglopSiteHosting for DNS records and by the pipeline stack.
export const EXISTING_DISTRIBUTION_ID = 'E2TTL20P31BLFF';
export const EXISTING_DISTRIBUTION_DOMAIN_NAME = 'd3rkihtvf9jvm7.cloudfront.net';
export const EXISTING_DISTRIBUTION_ORIGIN_DOMAIN =
  'ooglop-site-root-site-s3-bucket.s3.us-east-1.amazonaws.com';
export const EXISTING_DISTRIBUTION_COMMENT =
  'This cloudfront distribution fronts the S3 source for ooglopsite, pluging in the domain to cname.';

import * as cdk from 'aws-cdk-lib';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import * as lambdaEventSources from 'aws-cdk-lib/aws-lambda-event-sources';
import { Construct } from 'constructs';
import * as path from 'node:path';

export interface MusicBackendStackProps extends cdk.StackProps {
  siteDomain?: string;
}

export class MusicBackendStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: MusicBackendStackProps = {}) {
    super(scope, id, props);

    const onDemand = dynamodb.BillingMode.PAY_PER_REQUEST;
    const retain = cdk.RemovalPolicy.RETAIN;

    const folders = new dynamodb.Table(this, 'FoldersTable', {
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'folderId', type: dynamodb.AttributeType.STRING },
      billingMode: onDemand,
      removalPolicy: retain,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
    });

    const songs = new dynamodb.Table(this, 'SongsTable', {
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: onDemand,
      removalPolicy: retain,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
    });

    const performances = new dynamodb.Table(this, 'SongPerformancesTable', {
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: onDemand,
      removalPolicy: retain,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      stream: dynamodb.StreamViewType.NEW_IMAGE,
    });
    performances.addGlobalSecondaryIndex({
      indexName: 'SongHistoryIndex',
      partitionKey: { name: 'songHistoryKey', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'createdAt', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.INCLUDE,
      nonKeyAttributes: [
        'performanceId',
        'songId',
        'songTitleSnapshot',
        'kind',
        'createdAt',
        'localDate',
        'accuracy',
        'notesGraded',
        'notesHit',
        'notesMissed',
        'activePracticeMs',
      ],
    });

    const performanceNotes = new dynamodb.Table(this, 'PerformanceNotesTable', {
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: onDemand,
      removalPolicy: retain,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
    });

    const stats = new dynamodb.Table(this, 'StatsTable', {
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: onDemand,
      removalPolicy: retain,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      timeToLiveAttribute: 'expiresAt',
    });

    const uploads = new s3.Bucket(this, 'MusicUploadsBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: retain,
      autoDeleteObjects: false,
      cors: [
        {
          allowedMethods: [s3.HttpMethods.POST, s3.HttpMethods.GET, s3.HttpMethods.HEAD],
          allowedOrigins: [
            'http://localhost:5173',
            ...(props.siteDomain ? [`https://${props.siteDomain}`] : []),
          ],
          allowedHeaders: ['*'],
          exposedHeaders: ['ETag'],
          maxAge: 3000,
        },
      ],
      lifecycleRules: [{ abortIncompleteMultipartUploadAfter: cdk.Duration.days(7) }],
    });

    const userPool = new cognito.UserPool(this, 'MusicUserPool', {
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: { email: { required: true, mutable: true } },
      removalPolicy: retain,
    });
    const userPoolClient = new cognito.UserPoolClient(this, 'MusicUserPoolClient', {
      userPool,
      generateSecret: false,
      authFlows: { userSrp: true },
      preventUserExistenceErrors: true,
    });

    const backendDir = path.join(__dirname, '../../../backend/features/music_learning');
    const makeFunction = (
      name: string,
      handler: string,
      environment: Record<string, string>,
      timeoutSeconds = 20,
      memory = 512,
    ) =>
      new lambda.Function(this, name, {
        code: lambda.Code.fromAsset(backendDir, {
          exclude: ['tests/**', '**/__pycache__/**', '**/*.pyc', '.pytest_cache/**', '.venv/**'],
        }),
        handler,
        runtime: lambda.Runtime.PYTHON_3_13,
        timeout: cdk.Duration.seconds(timeoutSeconds),
        memorySize: memory,
        environment,
      });

    const commonEnv = {
      FOLDERS_TABLE: folders.tableName,
      SONGS_TABLE: songs.tableName,
      PERFORMANCES_TABLE: performances.tableName,
      PERFORMANCE_NOTES_TABLE: performanceNotes.tableName,
      STATS_TABLE: stats.tableName,
      UPLOADS_BUCKET: uploads.bucketName,
    };

    const aggregator = makeFunction(
      'PerformanceAggregatorFunction',
      'aggregator.aggregate_performance.handler',
      commonEnv,
      30,
      512,
    );
    stats.grantReadWriteData(aggregator);
    const deadLetter = new sqs.Queue(this, 'AggregatorDlq', {
      retentionPeriod: cdk.Duration.days(14),
    });
    aggregator.addEventSource(
      new lambdaEventSources.DynamoEventSource(performances, {
        startingPosition: lambda.StartingPosition.TRIM_HORIZON,
        batchSize: 10,
        bisectBatchOnError: true,
        retryAttempts: 3,
        onFailure: new lambdaEventSources.SqsDlq(deadLetter),
      }),
    );

    const foldersFn = makeFunction('FoldersFunction', 'handlers.folders.handler', commonEnv);
    folders.grantReadWriteData(foldersFn);
    songs.grantReadData(foldersFn);

    const songsFn = makeFunction('SongsFunction', 'handlers.songs.handler', commonEnv);
    songs.grantReadWriteData(songsFn);
    folders.grantReadData(songsFn);
    uploads.grantReadWrite(songsFn);

    const performancesFn = makeFunction(
      'PerformancesFunction',
      'handlers.performances.handler',
      commonEnv,
    );
    performances.grantReadWriteData(performancesFn);
    performanceNotes.grantReadWriteData(performancesFn);
    songs.grantReadData(performancesFn);

    const statsFn = makeFunction('StatsFunction', 'handlers.stats.handler', commonEnv);
    stats.grantReadData(statsFn);
    performances.grantReadData(statsFn);
    songs.grantReadData(statsFn);

    const meFn = makeFunction('MeFunction', 'handlers.me.handler', commonEnv);
    meFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['cognito-idp:GetUser'],
        resources: [userPool.userPoolArn],
      }),
    );

    const authorizer = new HttpJwtAuthorizer(
      'CognitoAuthorizer',
      `https://cognito-idp.${this.region}.amazonaws.com/${userPool.userPoolId}`,
      { jwtAudience: [userPoolClient.userPoolClientId] },
    );

    const api = new apigwv2.HttpApi(this, 'MusicHttpApi', {
      corsPreflight: {
        allowOrigins: [
          'http://localhost:5173',
          ...(props.siteDomain ? [`https://${props.siteDomain}`] : []),
        ],
        allowHeaders: ['authorization', 'content-type'],
        allowMethods: [
          apigwv2.CorsHttpMethod.GET,
          apigwv2.CorsHttpMethod.POST,
          apigwv2.CorsHttpMethod.PATCH,
          apigwv2.CorsHttpMethod.DELETE,
          apigwv2.CorsHttpMethod.OPTIONS,
        ],
        maxAge: cdk.Duration.hours(1),
      },
    });

    const addRoutes = (
      fn: lambda.IFunction,
      routes: { path: string; methods: apigwv2.HttpMethod[] }[],
    ) => {
      const integration = new HttpLambdaIntegration(`${fn.node.id}Integration`, fn);
      for (const route of routes) {
        for (const method of route.methods) {
          api.addRoutes({
            path: route.path,
            methods: [method],
            integration,
            authorizer,
          });
        }
      }
    };

    addRoutes(foldersFn, [
      { path: '/folders', methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST] },
      { path: '/folders/{folderId}', methods: [apigwv2.HttpMethod.PATCH, apigwv2.HttpMethod.DELETE] },
    ]);
    addRoutes(songsFn, [
      { path: '/songs', methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST] },
      {
        path: '/songs/{songId}',
        methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.PATCH, apigwv2.HttpMethod.DELETE],
      },
      { path: '/songs/{songId}/file', methods: [apigwv2.HttpMethod.GET] },
      {
        path: '/songs/{songId}/score',
        methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST],
      },
    ]);
    addRoutes(performancesFn, [
      {
        path: '/songs/{songId}/performances',
        methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST],
      },
      { path: '/performances', methods: [apigwv2.HttpMethod.GET] },
      { path: '/performances/{performanceId}', methods: [apigwv2.HttpMethod.GET] },
    ]);
    addRoutes(statsFn, [
      { path: '/stats/me', methods: [apigwv2.HttpMethod.GET] },
      { path: '/stats/song/{songId}', methods: [apigwv2.HttpMethod.GET] },
    ]);
    addRoutes(meFn, [{ path: '/me', methods: [apigwv2.HttpMethod.GET] }]);

    const apiUrl = api.apiEndpoint;
    new ssm.StringParameter(this, 'MusicUserPoolIdParam', {
      parameterName: '/ooglop/music/userPoolId',
      stringValue: userPool.userPoolId,
    });
    new ssm.StringParameter(this, 'MusicClientIdParam', {
      parameterName: '/ooglop/music/clientId',
      stringValue: userPoolClient.userPoolClientId,
    });
    new ssm.StringParameter(this, 'MusicApiUrlParam', {
      parameterName: '/ooglop/music/apiUrl',
      stringValue: apiUrl,
    });

    new cdk.CfnOutput(this, 'MusicApiUrl', { value: apiUrl });
    new cdk.CfnOutput(this, 'MusicUserPoolId', { value: userPool.userPoolId });
    new cdk.CfnOutput(this, 'MusicUserPoolClientId', { value: userPoolClient.userPoolClientId });
    new cdk.CfnOutput(this, 'MusicUploadsBucketName', { value: uploads.bucketName });
  }
}

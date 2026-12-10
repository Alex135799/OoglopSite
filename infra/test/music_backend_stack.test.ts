import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { MusicBackendStack } from '../lib/music/music_backend_stack';

describe('MusicBackendStack', () => {
  it('creates five on-demand tables, Python Lambdas, and a JWT-protected API', () => {
    const app = new cdk.App();
    const stack = new MusicBackendStack(app, 'TestMusic', {});
    const template = Template.fromStack(stack);

    template.resourceCountIs('AWS::DynamoDB::Table', 5);
    template.hasResourceProperties('AWS::DynamoDB::Table', {
      BillingMode: 'PAY_PER_REQUEST',
      StreamSpecification: { StreamViewType: 'NEW_IMAGE' },
    });
    template.hasResourceProperties('AWS::Cognito::UserPool', {
      AdminCreateUserConfig: { AllowAdminCreateUserOnly: true },
    });
    template.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'python3.13',
      Handler: 'handlers.folders.handler',
    });
    template.resourceCountIs('AWS::Lambda::Function', 6);
    template.hasResourceProperties('AWS::ApiGatewayV2::Authorizer', {
      AuthorizerType: 'JWT',
    });
  });
});

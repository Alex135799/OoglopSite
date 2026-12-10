export default function(rootS3BucketName : string) {
  return {
    version: '0.2',
    phases: {
      install: {
        "runtime-versions": {
          "nodejs": 22
        },
        commands: [
          "echo Installing...",
          "node --version",
          "npm --version",
          "npm ci"
        ]
      },
      pre_build: {
        commands: [
          "echo pre-build...",
          "npm test"
        ]
      },
      build: {
        commands: [
          "echo Build started on `date`",
          "export VITE_COGNITO_REGION=${AWS_REGION:-us-east-1}",
          "export VITE_COGNITO_USER_POOL_ID=$(aws ssm get-parameter --name /ooglop/music/userPoolId --query Parameter.Value --output text 2>/dev/null || echo '')",
          "export VITE_COGNITO_CLIENT_ID=$(aws ssm get-parameter --name /ooglop/music/clientId --query Parameter.Value --output text 2>/dev/null || echo '')",
          "export VITE_MUSIC_API_URL=$(aws ssm get-parameter --name /ooglop/music/apiUrl --query Parameter.Value --output text 2>/dev/null || echo '')",
          "echo Compiling the Node.js code",
          "npm run build"
        ]
      },
      post_build: {
        commands: [
          "echo Build completed on `date`",
          `aws s3 sync --delete ./dist s3://${rootS3BucketName}`,
          "DIST_ID=$(aws ssm get-parameter --name /ooglop/site/cloudfrontDistributionId --region us-east-1 --query Parameter.Value --output text 2>/dev/null || echo '')",
          "if [ -n \"$DIST_ID\" ]; then aws cloudfront create-invalidation --distribution-id $DIST_ID --paths '/*'; fi"
        ]
      }
    }
  }
}

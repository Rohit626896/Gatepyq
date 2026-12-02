# AWS deployment

The prepared architecture hosts the static website on AWS and retains the existing Supabase backend. It does not migrate the database to RDS or replace Supabase Auth with Cognito.

| Component | Service | Current state |
| --- | --- | --- |
| Website files | Private Amazon S3 bucket | CloudFormation template prepared; not provisioned |
| HTTPS and CDN | Amazon CloudFront | Route rewriting and cache configuration prepared; not provisioned |
| Questions, attempts, bookmarks, profiles | Supabase PostgreSQL | Schema, migrations and local integration tests ready; use `pnpm db:check` to verify the configured project |
| Signup/login | Supabase Auth | Frontend integration ready; live signup/email/OAuth verification pending |
| Question diagrams / original PDFs | Supabase Storage | Public diagrams and private originals use separate buckets; publication verification reports stay local |

```mermaid
flowchart LR
  Student[Student browser] --> CDN[CloudFront HTTPS]
  CDN --> S3[Private S3 static frontend]
  Student --> API[Supabase API and Auth]
  API --> PG[(PostgreSQL with RLS)]
  Student --> Storage[Supabase Storage diagrams]
```

The browser accesses Supabase over HTTPS using a public publishable/anon key. Database row policies and database functions enforce account isolation and grade submissions. There is no direct browser-to-PostgreSQL connection. AWS database credentials are not needed for this architecture.

The hosting template blocks public S3 access, permits origin reads only through its CloudFront distribution, and redirects browser traffic to HTTPS. CloudFront adds HSTS, content-type sniffing protection, frame blocking, a restricted referrer policy, and disabled camera/microphone/geolocation permissions. Apply the updated CloudFormation template for these headers to take effect; editing the repository does not change an existing AWS deployment.

`.env.example`, `.gitignore`, GitHub workflows and this infrastructure template contain configuration instructions rather than credentials and may be public. Real environment files, AWS profiles, generated import reports and local hosting metadata are ignored. Only `out/` is uploaded to S3. Do not upload the project directory or an environment file. The frontend never needs the Supabase secret/service-role key or AWS access keys.

## 1. Prepare Supabase

Follow [the database setup guide](../supabase/README.md). For a fresh project, run `supabase/setup.sql` once; it includes the existing 2025 Set 2 paper. For an existing installation, apply only outstanding migrations. Do not rerun the bootstrap on an existing database.

Create `.env.local` from `.env.example` and supply the public Supabase URL/key. Keep the server-only secret key local to trusted import/storage commands. The deployed frontend needs only the public variables; do not put a service-role key in a `NEXT_PUBLIC_` value.

Use [the paper import guide](PAPER-IMPORTS.md) for the 2023–2025 collection. Import only papers that are not already present.

## 2. Create AWS hosting

Use AWS CLI v2 with a configured profile, for example `gatepyq`. Its permissions must allow CloudFormation to manage the S3 and CloudFront resources in the template. No AWS credentials or CLI are configured by this repository.

Review [the template](../infrastructure/aws/static-site.json), then run these commands when ready to create billable AWS resources:

```sh
aws sts get-caller-identity --profile gatepyq
aws cloudformation validate-template --template-body file://infrastructure/aws/static-site.json --region ap-south-1 --profile gatepyq
aws cloudformation deploy --stack-name gatepyq-production --template-file infrastructure/aws/static-site.json --region ap-south-1 --profile gatepyq
aws cloudformation describe-stacks --stack-name gatepyq-production --query "Stacks[0].Outputs" --output table --region ap-south-1 --profile gatepyq
```

The initial stack uses its generated CloudFront hostname. Record the `SiteUrl`, `BucketName` and `DistributionId` outputs. This only provisions hosting; uploading the website is a separate step.

The bucket blocks public access. CloudFront reads it using an origin access control scoped to this distribution. It uses the regular S3 origin, not an S3 website endpoint. See [AWS's OAC guidance](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html).

## 3. Set the production origin and verify the backend

Set `NEXT_PUBLIC_SITE_URL` in `.env.local` to the exact `SiteUrl` stack output, without a path. In Supabase Auth, set the production Site URL and allow its exact `/auth/callback/` redirect. Keep the local development callback separately if needed. See [Supabase redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls).

```sh
pnpm deploy:check
pnpm deploy:check --live
```

The first command validates configuration without making a network call. The second makes read-only checks of the public database tables and Auth settings endpoint. Neither command imports questions or modifies accounts. Both fail clearly when required configuration is missing. The live check does not replace testing signup, email delivery, login, bookmarks and progress as two separate users.

## 4. Build and upload

```sh
pnpm test
pnpm build:production
pnpm aws:deploy --stack gatepyq-production --region ap-south-1 --profile gatepyq
pnpm aws:deploy --stack gatepyq-production --region ap-south-1 --profile gatepyq --apply
```

`build:production` refuses an unconfigured/demo backend and records a digest of the exported `out/` directory in ignored local state. The ordinary `pnpm build` remains available for local development. `aws:deploy` is a dry run unless `--apply` is present; the dry run needs no AWS credentials.

On apply, the uploader verifies the production build, checks its origin against the stack, reads the stack outputs, uploads hashed assets before pages, and waits for CloudFront cache invalidation. It never deletes existing bucket objects. Stable assets cache for five minutes, hashed assets for a year, and HTML requests revalidate. The CloudFront minimum TTL is zero so it respects HTML `no-cache`; see [AWS cache policy behavior](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cache-key-understand-cache-policy.html).

The route function maps `/practice/year/2023/` to its exported `index.html` internally. Browser query strings such as Auth's `code` and the question `session` remain available to the client. Unknown routes return the exported 404 page with HTTP 404, rather than rewriting every route to the homepage.

## 5. Use Gatepyq.com

Request/validate an ACM certificate for the desired hostname in **us-east-1**. Update the same stack with both parameters, replacing the certificate placeholder with its issued ARN:

```sh
aws cloudformation deploy --stack-name gatepyq-production --template-file infrastructure/aws/static-site.json --parameter-overrides DomainName=gatepyq.com CertificateArn=YOUR_ISSUED_US_EAST_1_CERTIFICATE_ARN --region ap-south-1 --profile gatepyq
```

Point the hostname to the `CloudFrontDomain` output. For a Route 53 apex domain use its CloudFront alias A/AAAA records; for another DNS provider use its supported apex alias mechanism. Add any other hostname, such as `www`, deliberately with matching certificate coverage and a redirect strategy. The template configures one hostname and does not change DNS automatically. [AWS certificate requirements](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cnames-and-https-requirements.html) explain the certificate region requirement.

After changing the hostname, update `NEXT_PUBLIC_SITE_URL`, the Supabase Site URL and callback allowlist, then rebuild with `build:production` and deploy again.

## Before calling the deployment complete

Open the homepage and a direct subject, year and topic URL in a fresh browser. Test signup and the real email confirmation link, login after refresh, two-user account isolation, retries, bookmarks, and saved progress. Check a question with a diagram, a numerical answer and a multiple-selection answer. Only the supplied/imported papers should appear.

Local tests cover PostgreSQL policies/grading/import rollback, large catalogues, paper validation and AWS route rewriting. No cloud resources have been created here, and the template has not been validated against an authenticated AWS account. Live email delivery, Storage, actual CDN behavior and production load are still unverified.

The S3 bucket is retained if the stack is deleted; old object versions expire after 30 days. Redeploy a previously reviewed source revision for rollback. Review retained resources and AWS/Supabase billing in their consoles.

If the database and login must also run in your AWS account, that is a separate backend migration: RDS PostgreSQL alone cannot replace Supabase's API, Auth, Storage and `auth.uid()` policy integration.

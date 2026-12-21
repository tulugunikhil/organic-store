# PureHarvest Marketplace

A full-stack organic grocery marketplace built with React + Vite on the frontend and Express on the backend.

## Features
- Organic storefront with rotating daily deal banner
- Category pages for rice, fruits, pulses, oils, dairy, and vegetables
- Product cards with pricing and cart flow
- Checkout with per-product FIFO stock queues and a two-minute online-payment reservation
- Demo payment confirmation; card and UPI payments are not actually processed
- Buyer, seller, and admin login flow
- Email OTP password recovery for buyer, seller, and admin accounts
- Five consecutive failed password attempts lock sign-in for 30 minutes and trigger an email alert
- Seller dashboard to add products and view stock
- Admin dashboard for store overview and inventory insights
- Demo backend mode with fallback product catalog when MongoDB is not configured

## Tech stack
- Frontend: React, Vite, React Router
- Backend: Node.js, Express
- Database: MongoDB with Mongoose
- Styling: custom CSS and responsive storefront layout

## Local setup

### 1. Install dependencies

Backend:
1. cd server
2. npm install

Frontend:
1. cd client
2. npm install

Configure SMTP in `server/.env` to send password-reset codes and failed-login lockout alerts. Without SMTP, the lockout still applies and is shown on sign-in, but the email alert cannot be delivered.

Google sign-in requires an OAuth 2.0 Web client ID. Set the same ID as `GOOGLE_CLIENT_ID` in `server/.env` and `VITE_GOOGLE_CLIENT_ID` in `client/.env`, allow your local origin (for example `http://localhost:5173`) in Google Cloud, and restart both development servers.

### 2. Run the app

Backend:
1. cd server
2. npm start

Frontend:
1. cd client
2. npm run dev

The app will run at:
- Frontend: http://localhost:5173
- Backend: http://localhost:5000

## Optional Cloudflare Pages frontend with Cloud Run API

The Vite frontend can be deployed to Cloudflare Pages while the Express API runs on Google Cloud Run. A Pages Function proxies `/api/*` requests to the configured `API_ORIGIN`, keeping browser API requests same-origin.

1. Deploy the API with the existing GCP workflow. Add `GOOGLE_CLIENT_ID` as a GitHub Actions variable; the workflow passes it to Cloud Run for Google sign-in verification.
2. Create a Cloudflare Pages project named `pureharvest` using Direct Upload. Add GitHub Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
3. In the Pages project settings, add `API_ORIGIN` as a variable for Production and Preview, using the public Cloud Run API URL (not a localhost address).
4. Ensure the Google OAuth client allows the Pages domain as an authorized JavaScript origin.
5. Run the **Cloudflare Pages** workflow manually. The production deployment workflow uses AWS CloudFront instead.

The Pages function and Google login require those environment values to be configured before production traffic is sent.

## Manual deployment (GitHub Actions + Azure Container Apps)

The Azure Container Apps workflow is manual-only; the production split uses Azure Cosmos DB without deploying duplicate app containers. If running the Azure workflow manually, it requires GitHub Actions variables and secrets.

Repository variables:
- `AZURE_CLIENT_ID`: client ID of the Terraform-created `pureharvest-github-deployer` identity
- `AZURE_TENANT_ID`: Terraform output `tenant_id`
- `AZURE_SUBSCRIPTION_ID`: Terraform output `subscription_id`
- `AZURE_RESOURCE_GROUP`: `pureharvest-demo-rg`
- `AZURE_ACR_NAME`: Terraform output; remove `.azurecr.io` from `acr_login_server`

Repository secret:
- `JWT_SECRET`: at least 32 random bytes, used to sign login tokens

Optional SMTP secrets:
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE`
- `SMTP_USER`
- `SMTP_PASS`
- `SMTP_FROM`

Set `CORS_ORIGINS` to a comma-separated list of trusted frontend origins if the API is accessed cross-origin. Production defaults to no cross-origin access. Production must use MongoDB and SMTP for OTP login; the API refuses auth requests without storage and fails to start without a strong JWT secret.

Existing accounts created before password hashing must be migrated before production. Back up the database, point `MONGO_URI` at the intended database, then explicitly run `npm run migrate:passwords` from `server/` with `CONFIRM_PASSWORD_MIGRATION=YES` set in the environment (in PowerShell: `$env:CONFIRM_PASSWORD_MIGRATION='YES'`). The command does not run automatically during startup.
Create new admin or seller accounts from a trusted terminal using `npm run provision:user` in `server/`; the password is entered without echo and stored hashed. Public registration only creates buyer accounts.

Demo auth is disabled by default and cannot be enabled in production. For local-only demo accounts, set `DEMO_AUTH_ENABLED=true` and provide `DEMO_ADMIN_EMAIL`, `DEMO_ADMIN_PASSWORD`, `DEMO_SELLER_EMAIL`, and `DEMO_SELLER_PASSWORD` in `server/.env`. Do not reuse demo credentials in production.
The authentication rate limit uses an in-process store; configure a shared store before scaling the API horizontally.

The values can be configured at GitHub Repository settings > Secrets and variables > Actions. Terraform outputs the Azure identity, tenant, subscription, registry, resource group, and Container App names.

## Optional cost-optimized GCP deployment

The manual GCP workflow can deploy a separate demo split using:
- Google Cloud Run for the API and web container, with scale-to-zero billing
- MongoDB Atlas Free for the database
- Google Artifact Registry for container images
- Optional Azure Container Apps as a fallback or second deployment target

Official provider pricing for this split includes GCP Cloud Run free usage, 0.5 GiB of Artifact Registry storage free, and MongoDB Atlas free-tier 512 MiB storage. Azure Container Apps can also scale to zero, so the final bill should be based on the provider and region where traffic is lowest.

Terraform infrastructure is in `infra/gcp`. GitHub Actions variables required by `.github/workflows/gcp-multicloud-ci-cd.yml`:
- `GCP_PROJECT_ID`
- `GCP_REGION`
- `GCP_WORKLOAD_IDENTITY_PROVIDER`
- `GCP_SERVICE_ACCOUNT`

Create the `pureharvest-mongo-uri` and `pureharvest-jwt-secret` Google Secret Manager secrets before deploying, or use the Terraform variables in `infra/gcp` to create them.

## Optional AWS + GCP hybrid delivery

For a separate hybrid deployment, AWS S3 and CloudFront serve the frontend, while GCP Cloud Run runs the API and MongoDB Atlas stores the data.

AWS Terraform:
- `infra/aws-hybrid`
- Required variables: `bucket_name` and `gcp_api_url`
- Optional: `aws_region`, which defaults to `us-east-1`

GitHub Actions variables:
- `AWS_DEPLOY_ROLE_ARN`
- `AWS_S3_BUCKET`
- `CLOUDFRONT_DISTRIBUTION_ID`

CloudFront serves static assets from S3 and forwards `/api/*` requests to the GCP Cloud Run API. This avoids running an AWS API server and keeps the frontend globally cached.

## Three-cloud deployment

The production workflow deploys one split application across the providers:
- AWS S3 + CloudFront serves the React frontend and routes `/api/*` traffic to Cloud Run.
- GCP Cloud Run runs the Node.js API with scale-to-zero billing.
- Azure Cosmos DB with MongoDB API stores application data through the existing Mongoose connection.

Only `.github/workflows/tricloud-ci-cd.yml` deploys automatically on `main`. Other provider-specific deployment workflows are manual-only to avoid duplicate app stacks. The GCP API receives the Azure connection string as `MONGO_URI` from Google Secret Manager, and the workflow configures its CORS origin from CloudFront.

Required GitHub Actions variables:
- `AWS_DEPLOY_ROLE_ARN`
- `AWS_S3_BUCKET`
- `CLOUDFRONT_DISTRIBUTION_ID`
- `GCP_PROJECT_ID`
- `GCP_REGION`
- `GCP_WORKLOAD_IDENTITY_PROVIDER`
- `GCP_SERVICE_ACCOUNT`
- `GOOGLE_CLIENT_ID`

Required GitHub Actions secret:
- `AZURE_MONGO_URI`

The Azure Cosmos DB account is provisioned by `infra/azure`. Copy `primary_mongodb_connection_string` from the account as `AZURE_MONGO_URI`. Optionally set `AWS_FRONTEND_ORIGIN` to the HTTPS CloudFront/custom-domain origin; if unset, the workflow discovers the CloudFront default domain. Add the resulting frontend origin to the Google OAuth client's authorized JavaScript origins.

## Manual deployment (GitHub Actions + AWS EKS)

Pull requests build the frontend and check backend JavaScript. The AWS EKS deployment is manual-only and is separate from the production three-cloud split. When explicitly run, it builds both container images, pushes them to private Amazon ECR repositories, and deploys them to EKS. GitHub Actions assumes a narrowly scoped AWS role using OIDC; no long-lived AWS access key, Docker Hub credential, or public Jenkins endpoint is needed. MongoDB runs as a private in-cluster StatefulSet with an 8 GiB persistent EBS volume and generated credentials; the app receives a separate read/write database user. The web app is exposed on NodePort `30080`, and its Nginx container proxies `/api` requests to the internal API service.

### AWS infrastructure setup

The Terraform configuration in `infra/terraform` creates a VPC with two public subnets, an EKS cluster and two on-demand `t3.medium` worker nodes, two private ECR repositories, and a GitHub OIDC role. The role trust is restricted to this repository's immutable GitHub subject for `main` and its Kubernetes administrator access is scoped to the `pureharvest` namespace.

1. Install Terraform 1.5+ and configure AWS CLI credentials with permission to create the listed EKS, EC2/VPC, ECR, IAM, and CloudWatch resources.
2. From `infra/terraform`, run `terraform init`, `terraform validate`, and `terraform plan`. Review the plan and the estimated ongoing charges below before applying. No AWS resources are created by `plan`.
3. Only after approving the reviewed plan, run `terraform apply`. The AWS identity that applies it receives cluster-creator administrator access for the initial namespace setup.
4. Configure `kubectl` and create the namespace:
   ```sh
   aws eks update-kubeconfig --region us-east-1 --name pureharvest-prod
   kubectl apply -f k8s/namespace.yaml
   ```
5. In the GitHub repository, add the Terraform output `github_deploy_role_arn` as an Actions **variable** named `AWS_DEPLOY_ROLE_ARN`. The workflow generates and stores MongoDB credentials and a strong JWT secret as Kubernetes secrets. If login OTP emails are required, set the `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` Actions secrets.
6. Push to `main`. The deploy workflow validates configuration, assumes the AWS role via OIDC, pushes images to ECR, updates the API secret, deploys both manifests, and waits for both rollouts.

The Terraform defaults target EKS 1.37 in `us-east-1` and two `t3.medium` nodes. Estimate at 730 hours/month: approximately $73 for the EKS standard-support control plane, $60.74 for worker compute, $7.30 for the workers' public IPv4 addresses, and $3.20 for 40 GB of worker gp3 disks — about **$144/month before MongoDB storage, ECR storage, CloudWatch logs, data transfer, taxes, and other usage**. An 8 GiB gp2 MongoDB volume adds about $0.80/month at the current gp2 baseline, prorated while provisioned. Pricing varies by region and date. After the first successful deployment, GitHub Actions schedules cleanup for 24 hours later; it removes the EKS cluster, workers, MongoDB EBS volume, VPC, ECR repositories, and cluster logs. The cleanup Lambda and IAM roles remain but have no standing compute or storage charge. You can also run `terraform destroy` manually before then.

After deployment, obtain a node's public IP with `kubectl get nodes -o wide` and open `http://<node-public-ip>:30080`. The API and MongoDB services are internal to the cluster; MongoDB is not exposed publicly. The EKS public API endpoint defaults to accepting network connections from any IPv4 address, but still requires IAM authentication; use `cluster_endpoint_public_access_cidrs` to restrict it when you have stable client IPs. This baseline does not provide a custom domain or HTTPS; add a load balancer and TLS before using it as a public production storefront. GitHub Actions deployments require the `pureharvest` namespace to exist before the first run.

Jenkins is not part of this deployment path. To run locally with Docker Compose, use `docker compose up --build -d` from the repository root; the app is available at `http://localhost:8080`.

## Project structure
- client/src/pages: storefront, auth, seller, dashboard, category, checkout pages
- client/src/components: reusable storefront and UI components
- server/routes: Express routes for products and auth
- server/controllers: request handling logic
- server/models: MongoDB schema definitions

## Notes
- Authentication requires MongoDB unless explicit non-production demo auth is enabled. No built-in admin or seller credentials are shipped.
- Product stock queues and reservation timeouts require MongoDB. Unpaid online reservations expire after two minutes and return their stock to the next eligible queued order.
- Buyer and seller login send a one-time OTP by email after the password is accepted. Seller login also requires the account's GST number. Configure SMTP for OTP delivery. Only explicit non-production demo mode can return an OTP in the API response. OTPs expire after ten minutes, are stored as keyed hashes, and allow at most five guesses.
- This project is currently focused on storefront polish and marketplace UX before deeper production-grade features are added.
- Run backend auth tests with `npm --prefix server test`. With the frontend available at `http://localhost:5173`, run `npm --prefix client test` for WCAG 2.1 AA axe scans in Firefox and WebKit plus route smoke tests in Chromium, Firefox, and WebKit. The browser suite performs no registration, order, or payment submissions.

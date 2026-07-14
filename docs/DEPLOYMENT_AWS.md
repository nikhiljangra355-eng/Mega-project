# AWS Deployment

Two paths, in increasing production-readiness. Path B is what you should describe in interviews; Path A is the cheapest way to get a live demo URL.

## Path A — Single EC2 + docker-compose (demo / free tier)

1. **EC2**: t3.small (Ubuntu 22.04), security group allowing 80/443 (world) + 22 (your IP only).
2. Install Docker + compose plugin, clone the repo.
3. Create `server/.env` with real secrets (`openssl rand -hex 48` for JWT secrets). Point `MONGO_URI` at **MongoDB Atlas free tier** (M0) rather than self-hosting Mongo — backups, monitoring and replica set for free, and it keeps the transactions code path available.
4. `docker compose up -d --build` — Nginx (client container) serves the SPA and proxies `/api` to the server container.
5. Add TLS: point a domain at the instance, run certbot on the host Nginx, or put **CloudFront** in front.

Limits: single point of failure, manual deploys, vertical scaling only. Say exactly that in interviews — then describe Path B.

## Path B — Production architecture (ECS Fargate)

```mermaid
flowchart TB
    U[Users] --> CF[CloudFront CDN]
    CF -->|static /| S3[S3 bucket: client build]
    CF -->|/api/*| ALB[Application Load Balancer]
    subgraph VPC
        subgraph "Public subnets"
            ALB
        end
        subgraph "Private subnets"
            T1[ECS Fargate task 1]
            T2[ECS Fargate task 2]
            EC[(ElastiCache Redis)]
        end
    end
    ALB --> T1 & T2
    T1 & T2 --> EC
    T1 & T2 --> ATLAS[(MongoDB Atlas\nsame region, VPC-peered)]
    T1 & T2 --> CW[CloudWatch logs/metrics]
    SM[Secrets Manager] -.->|injected at task start| T1 & T2
```

| Concern | Service | Notes |
| --- | --- | --- |
| Frontend | S3 + CloudFront | `vite build` output; immutable cache for `/assets/*`, no-cache for `index.html` |
| API compute | ECS Fargate | 2+ tasks across AZs; no servers to patch. (EKS if the org is Kubernetes-first; Fargate is the lower-ops answer) |
| Images | ECR | pushed by CI, tagged with the git SHA — deploys are traceable and rollbackable |
| Load balancing | ALB | health checks hit `/health`; only healthy tasks receive traffic |
| Database | MongoDB Atlas (or DocumentDB) | Atlas preferred: true MongoDB semantics, VPC peering, point-in-time restore |
| Cache | ElastiCache Redis | same private subnets as tasks |
| Secrets | Secrets Manager → task definition | never baked into images or env files in git |
| Autoscaling | ECS target tracking | e.g. keep average CPU at 60%; scales task count, ALB absorbs it because the API is stateless |
| Logs/metrics/alarms | CloudWatch | JSON logs from winston; alarm on 5xx rate and p99 latency |

**Why this scales**: the API tier is stateless (see ARCHITECTURE.md) — rate limits, sessions, and cache all live in Redis/Mongo, so ECS can add/remove tasks freely. Graceful shutdown (SIGTERM handler) means scale-in events don't drop in-flight requests.

## CD pipeline (extends `.github/workflows/ci.yml`)

On merge to `main`, after tests pass:

```yaml
- uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: ${{ secrets.AWS_DEPLOY_ROLE_ARN }}   # OIDC — no long-lived AWS keys in GitHub
    aws-region: ap-south-1
- uses: aws-actions/amazon-ecr-login@v2
- run: |
    docker build -t $ECR/shopsphere-server:${GITHUB_SHA} ./server
    docker push $ECR/shopsphere-server:${GITHUB_SHA}
    aws ecs update-service --cluster shopsphere --service api \
      --force-new-deployment
- run: |                       # client: build → S3 → invalidate CDN
    cd client && npm ci && npm run build
    aws s3 sync dist "s3://$BUCKET" --delete \
      --cache-control "public,max-age=31536000,immutable" --exclude index.html
    aws s3 cp dist/index.html "s3://$BUCKET/index.html" --cache-control "no-cache"
    aws cloudfront create-invalidation --distribution-id $CF_ID --paths "/index.html"
```

Deployment style: ECS **rolling update** (new tasks start, pass `/health`, old tasks drain). Blue/green via CodeDeploy is the upgrade when you need instant rollback.

Key interview point — **OIDC over access keys**: the GitHub workflow assumes an IAM role via OpenID Connect federation. No long-lived AWS credentials exist in GitHub secrets to be leaked.

## Production checklist

- [ ] JWT secrets from Secrets Manager (server refuses to boot without them)
- [ ] Atlas: replica set → set `USE_TRANSACTIONS=true`
- [ ] `CLIENT_URL` set to the real origin (CORS)
- [ ] ALB idle timeout > server keep-alive timeout (avoids 502s)
- [ ] CloudWatch alarms: 5xx rate, p99 latency, ECS task count, Redis/Mongo connection errors
- [ ] Atlas IP allowlist / VPC peering — DB is never public
- [ ] Budget alarm (billing surprises are real)

# Running costs

Prices checked **2 December 2026** (US dollars, AWS region US East (Ohio), on-demand). Prices change, so re-check them in the [AWS Pricing Calculator](https://calculator.aws/) before launch. SRCA owns every account below; no service is billed to a developer.

## Monthly estimate

| Service | What it does | Monthly cost | Notes |
|---|---|---|---|
| Elastic Load Balancer (ALB) | Sends visitors to the web servers, handles HTTPS | **$17 – 22** | $0.0225/hour (~$16.43) plus a small usage charge |
| EC2 web server(s), t4g.micro | Runs the website | **$6 – 13** | ~$6.13 each; 1 normally, 2 if traffic grows (auto scaling) |
| EC2 disk (8 GB) | Server disk | **$1** | |
| RDS PostgreSQL, db.t4g.micro | The database | **~$12** | Single-AZ. Multi-AZ standby would double this |
| RDS storage (20 GB) + backups | Data and 7 days of daily backups | **~$2.50** | Backup storage up to the database size is free |
| Public IPv4 addresses | Every public IP AWS gives out | **$11 – 15** | $0.005/hour each: load balancer (2), web server, database. Turning off "public access" on the database after launch saves ~$3.65 |
| Secrets Manager | Stores the database password | **~$0.80** | $0.40 per secret (database + app secrets) |
| CloudFront | HTTPS address (`…cloudfront.net`), no domain needed | **$0** | Free plan, or pay-as-you-go inside the always-free allowance. See docs/https-cloudfront.md |
| Certificate (AWS Certificate Manager) | HTTPS for srcasolomons.org | **$0** | Free with CloudFront |
| Amazon SES | Staff alerts about new and assigned inquiries (docs/email-dns-setup.md) | **< $1** | $0.10 per 1,000 emails à la carte (new accounts start on the Essentials plan at $0.16 per 1,000, with no monthly fee) |
| AI (inquiry triage, voice transcripts, photo privacy check) | Open-source models that run on SRCA's own server | **$0** | No per-use fees and no outside AI company. They need the 2 GB server (t4g.small, about $6/month more than t4g.micro) |
| Google Maps JavaScript API | Impact map | **$0** | 10,000 free map loads every month; then $7 per 1,000 |
| Domain name: srcasolomons.org (Porkbun) | The website and email address | **~$1** | $7.98 the first year, about $11.84 a year after. DNS at Porkbun is free (no Route 53 needed) |
| **Total** | | **≈ $55 – 70 / month** | Up to ~$85 if it scales to 2 servers all month |

**Data transfer:** the first 100 GB/month out to the internet is free. The site is designed to be light (pages under 1 MB), so SRCA should stay inside it.

## Assumptions
- Up to ~5,000 visitors a month and fewer than 10,000 impact-map loads.
- 1 web server most of the time; auto scaling allows 2.
- Database stays under 20 GB (photos are compressed to ~150 KB, so 20 GB holds well over 100,000 photos).
- Fewer than 1,000 emails a month (staff alerts only; no automatic emails to the public).
- No NAT gateway (it would add ~$33/month); servers sit in public subnets behind security groups.
- AI features run on SRCA's own server with open-source models, so they add no per-use cost. See docs/ai-triage.md.

## How to keep it inside SRCA's budget
1. Create an **AWS Budget** (Billing → Budgets) at SRCA's monthly limit with email alerts at 80% and 100%.
2. In Google Cloud, set a **quota cap** on Maps JavaScript API map loads (e.g. 9,000/day) so the map can never create a surprise bill.
3. After launch, turn **off public access** on the database (the website reaches it privately inside the VPC).
4. A 1-year **Reserved Instance** for the database cuts its cost by about a third once SRCA is sure it will keep the site.

Sources: AWS pricing pages for Elastic Load Balancing, EC2, RDS for PostgreSQL, Secrets Manager, SES and VPC; Google Maps Platform pricing; Porkbun .org pricing (checked 2 December 2026).

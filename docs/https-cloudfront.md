# Free HTTPS with CloudFront (no domain needed)

The site gets a free HTTPS address like `https://d1234abcd.cloudfront.net`.
CloudFront sits in front of the Elastic Beanstalk server and handles the padlock (certificate).
No domain to buy, no certificate to manage. A real domain can be added later without changing the app.

**Why HTTPS matters:** the field app only installs on a phone and works offline over HTTPS.
Logins also need HTTPS, because the login cookie is HTTPS-only on the live site.

**Cost:** $0 for a class project. Two ways CloudFront can be billed:
- If the console offers the **Free** plan ($0/month), pick it.
- If it doesn't (some new "Free Tier" AWS accounts can't use those plans), use **pay-as-you-go**. Its always-free allowance is far above what this project uses.
- Either way, set a $1 billing alert (step 6). Do **not** turn on paid extras such as WAF or security protections.

---

## 1. Find the Elastic Beanstalk address

1. Go to AWS Console → **Elastic Beanstalk** → your environment.
2. Copy the **Domain** shown at the top, for example `srca-env.eba-abc123.us-east-1.elasticbeanstalk.com`. Copy the address only, without `http://`.

## 2. Make an origin request policy (one time)

This tells CloudFront to pass logins, form data and the visitor's real protocol to the server.

1. AWS Console → **CloudFront** → **Policies** → **Origin request** tab → **Create origin request policy**.
2. Fill it in:
   - **Name:** `SRCA-forward-all`
   - **Headers:** choose **All viewer headers and the following CloudFront headers**, then add `CloudFront-Forwarded-Proto`.
   - **Query strings:** All
   - **Cookies:** All
3. Click **Create**.

## 3. Create the distribution

CloudFront → **Distributions** → **Create distribution**. The wizard's screens change from time to time, but these are the settings that matter:

| Setting | Value |
|---|---|
| Plan | **Free** if offered, otherwise pay-as-you-go |
| Origin domain | The Elastic Beanstalk address from step 1 (paste it; it is not an S3 bucket) |
| Origin protocol | **HTTP only**, port 80 |
| Viewer protocol policy | **Redirect HTTP to HTTPS** |
| Allowed HTTP methods | **GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE** (logins and forms need POST) |
| Cache policy | **CachingDisabled** |
| Origin request policy | **SRCA-forward-all** (from step 2) |
| Compress objects automatically | Yes |
| Web Application Firewall / security protections | **Do not enable** (costs money) |
| Alternate domain name, custom certificate | Leave blank |
| Default root object | Leave blank |

Click **Create distribution** and wait until **Last modified** stops saying "Deploying" (about 5 to 10 minutes).
Copy the **Distribution domain name**, for example `d1234abcd.cloudfront.net`.

## 4. Tell the app its public address

Elastic Beanstalk → your environment → **Configuration** → **Updates, monitoring, and logging** → **Environment properties** → add:

| Name | Value |
|---|---|
| `PUBLIC_URL` | `https://d1234abcd.cloudfront.net` (your address, no slash at the end) |
| `TRUST_PROXY_HOPS` | `2` (CloudFront + the load balancer). Use `1` if the environment is "single instance" with no load balancer. |

Click **Apply**. After this, anyone who opens the old `...elasticbeanstalk.com` address is sent to the HTTPS address automatically.

`TRUST_PROXY_HOPS` matters for security: the "too many wrong passwords" lockout counts by visitor IP.
With the wrong value, every visitor would look like the same CloudFront IP, and one person's typos could lock everybody out.

## 5. Let Google Maps work on the new address

Google Cloud Console → **APIs & Services → Credentials** → the Maps key → **Website restrictions** → add:

```
https://d1234abcd.cloudfront.net/*
```

Keep `http://localhost:3000/*` so it still works on laptops. Save; it can take about 5 minutes to apply.

## 6. Billing alert (2 minutes)

AWS Console → **Billing and Cost Management** → **Budgets** → **Create budget** → **Use a template** → **Zero spend budget**. Enter the team email.
AWS will email you if anything starts costing money.

## 7. Check it

1. Open `https://d1234abcd.cloudfront.net/health`. It should show `{"ok":true}`.
2. Open the home page. The padlock should show in the address bar.
3. Log in to `/admin`. If it loops back to the login page, recheck step 2 (cookies **All**, `CloudFront-Forwarded-Proto` header) and step 4.
4. Open `/impact-map` and check that the map shows.
5. On the Android phone, open `https://d1234abcd.cloudfront.net/field/`, log in, choose **Install app**, then run the offline test in `docs/field-app-acceptance-test.md`.

## The custom domain: srcasolomons.org

The domain is registered at **Porkbun** (about $8 the first year, about $12 a year after). It uses the same CloudFront distribution, with a free AWS certificate.

1. **Certificate.** AWS console, switch the region to **N. Virginia (us-east-1)** (CloudFront only uses certificates from there) → **Certificate Manager** → **Request** → public certificate → names `srcasolomons.org` and `www.srcasolomons.org` → **DNS validation** → Request.
2. **Prove we own it.** Porkbun → **Domain Management** → srcasolomons.org → **DNS**:
   - Delete Porkbun's default parking records (ALIAS and CNAME pointing at `pixie.porkbun.com`).
   - For each certificate record, add a **CNAME**. In **Host** type only the part before the domain (`_abc123.srcasolomons.org.` → `_abc123`); **Answer** is the value AWS shows.
   - Wait until the certificate says **Issued** (usually 5–30 minutes).
3. **CloudFront** → the distribution → **Edit** → **Alternate domain names**: `srcasolomons.org` and `www.srcasolomons.org` → **Custom SSL certificate**: the new one → Save. Wait for it to deploy.
4. **Point the domain at CloudFront** (Porkbun DNS):

   | Type | Host | Answer |
   |---|---|---|
   | ALIAS | *(blank)* | `d3sxnrbqe0g9cg.cloudfront.net` |
   | CNAME | `www` | `d3sxnrbqe0g9cg.cloudfront.net` |
5. **Beanstalk** environment property `PUBLIC_URL` = `https://srcasolomons.org` → Apply. The old `…cloudfront.net` and `…elasticbeanstalk.com` addresses now redirect to the domain.
6. **Google Maps key:** add `https://srcasolomons.org/*` and `https://www.srcasolomons.org/*` to the website restrictions.
7. **Email** from the domain: see [email-dns-setup.md](email-dns-setup.md).

Check: `https://srcasolomons.org/health` shows `{"ok":true}`, the padlock shows, `/admin` login works and the impact map loads.

At handoff, move the domain to an SRCA-owned Porkbun account (Porkbun: **Domain Management → Transfer to another Porkbun account**; free).

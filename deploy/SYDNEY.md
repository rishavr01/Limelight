# Limelight on EC2 in Sydney

These are operator steps for a future approved rollout. Start on a dedicated staging host with disposable MongoDB data and a private staging bucket using a separate copy of the policy scoped to that bucket. Keep production credentials off staging.

## Storage and identity

1. In the intended account, use a reviewer's AWS CLI profile for these read-only checks. The application role deliberately lacks bucket administration and listing access.

```sh
aws sts get-caller-identity
aws s3api get-bucket-location --bucket limelight-s3-bucket
aws s3api get-public-access-block --bucket limelight-s3-bucket
aws s3api get-bucket-encryption --bucket limelight-s3-bucket
aws s3api get-bucket-policy-status --bucket limelight-s3-bucket
```

Require ap-southeast-2, all four Block Public Access flags true and default encryption. Review account settings, ACLs, access points and any bucket policy for other grants. A missing policy can return NoSuchBucketPolicy. The supplied policy assumes SSE-S3. For customer-managed KMS encryption, review key policy and narrowly scoped kms:GenerateDataKey and kms:Decrypt grants before proceeding. Leave ACLs disabled and the bucket private.

2. Use the existing LimelightS3MediaAccess role and policy. Verify the EC2 service trust principal ec2.amazonaws.com and compare its permissions with limelight-s3-policy.json. In the EC2 console in Sydney select the dedicated Limelight host, Actions → Security → Modify IAM role, and attach its instance profile. Require IMDSv2. Avoid sharing Zentra's instance. Processes with metadata access on one instance can obtain the same role credentials and use the other application's permissions.
3. Run `aws configure list` and `aws sts get-caller-identity` under the service account on the host. Verify the credential source is the instance role and the ARN matches the intended assumed role. Keep static keys, shared profiles and endpoint overrides out of the service environment. The Node SDK uses its default credential chain. No AWS credentials belong in Vite.

## Combined release

Use a dedicated unprivileged account, Node 24 LTS and npm. Allow HTTPS ingress, HTTP only for redirect or certificate validation, and restricted management access. Keep 5000 and MongoDB private. Provide outbound S3 and existing MongoDB connectivity, including any required database network allowlisting. Retain the previous release and protected environment for rollback.

From the release root run `npm run build:render` cleanly without a remote VITE_API_URL. This installs both lockfiles and builds frontend/dist. Run `npm start` from the root under a supervisor such as systemd with WorkingDirectory set to the release root, the service account, a PATH including Node and Restart=on-failure. This serves the SPA, API and Socket.IO together. Use one Node process.

Store backend/.env outside version control with service-only read access. For production retain the existing MONGO_URI, JWT_SECRET, ERP and Website Admin settings, and all Cloudinary configuration. Check administrator initialization settings carefully since changing configured passwords can rotate accounts at startup. Set CLIENT_URL and PUBLIC_SITE_URL to the exact HTTPS origin without a trailing slash. Set PORT=5000 and TRUST_LOOPBACK_PROXY=true only behind a local trusted proxy. Set AWS_REGION=ap-southeast-2 and S3_BUCKET=limelight-s3-bucket. Start with MEDIA_STORAGE=cloudinary. The root start script sets SERVE_FRONTEND=true.

Example nginx configuration in the http context, replacing the example name and certificate paths with approved values. Use a valid certificate with automatic renewal. Check nginx -t before reload.

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
}
server {
    listen 80;
    server_name limelight.example.com;
    return 301 https://limelight.example.com$request_uri;
}
server {
    listen 443 ssl;
    server_name limelight.example.com;
    ssl_certificate /etc/letsencrypt/live/limelight.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/limelight.example.com/privkey.pem;
    client_max_body_size 105m;
    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 90s;
    }
}
```

Allow memory for concurrent multipart requests. The application accepts one 8 MiB file or up to ten 10 MiB work photos per request. Avoid logging bodies, authorization headers or signed URLs.

## Acceptance and rollback

1. Check /api/health locally and over HTTPS for success and database connected. This does not test S3. Verify ERP and Website Admin sign-ins, cross-portal denial, ERP Socket.IO notifications and legacy public and authenticated media.
2. Set MEDIA_STORAGE=s3 on staging and restart. Upload a disposable PNG from Website Admin. Confirm the media row has an s3:limelight/website/ identifier and /api/media/ URL. Verify the object with an operator identity and check anonymous direct S3 access is denied. Test a logo, section MP4, PDF and supported GLB. Verify a saved draft blocks archival and archive a separate unused test upload.
3. Use the returned MP4 path with `curl -i -H 'Range: bytes=0-15' https://limelight.example.com/api/media/REPLACE.mp4 --output /tmp/limelight-range` and inspect the response headers for 206, Content-Range and video/mp4. Play and seek on mobile. Test private enquiry, Recce and work photos with authorized and unauthorized accounts. Confirm stable IDs in MongoDB, expiry after 15 minutes and fresh links after reloading. Private reads require the browser to reach S3. Check deletion on disposable work images only.
4. Repeat the configuration with the approved production host, original database and production bucket only after acceptance. To revert new writes set MEDIA_STORAGE=cloudinary and restart. Keep S3 configuration and role for existing S3 reads and deletes. A pre-S3 release cannot serve S3 references. After S3 writes, roll back only to a compatible build or restore approved prior CMS versions while retaining a compatible private reader. Preserve both stores and database records.

Website objects are public via the app as soon as uploaded, including drafts. Use only approved public material. The browser still reduces CMS images to WebP up to 1920 px. S3 provides no Cloudinary responsive variants, automatic quality/format selection, video scaling/transcoding, generated posters or server-side photo normalization. Prepare MP4s for web playback and supply posters. Review original private photos for metadata. Signature checks do not scan for malware. Database and storage operations are separate and failed saves can leave orphan objects. Review them manually without broadening runtime deletion rights.

AWS references include [EC2 roles](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/iam-roles-for-amazon-ec2.html), [Node credentials](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html) and [S3 Block Public Access](https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html).

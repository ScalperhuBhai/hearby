# Deploying Hearby

## Live: https://vixitai.com/hearby/ (Docker behind an existing nginx, sub-path)

The public demo runs the Docker image from this repo, built with `HEARBY_BASE_PATH=/hearby`, bound to
`127.0.0.1:47100`, behind the site's nginx with [nginx-subpath.conf](./nginx-subpath.conf) (prefix stripped, WebSocket
upgrade on `/hearby/rt`). Data lives in the `hearby-data` volume. Each visitor's demo neighbourhood is private and
deleted after 24 hours (`SANDBOX_TTL_HOURS`); at most 30 new demo neighbourhoods per address per hour (`SANDBOX_PER_HOUR`).

```bash
docker build --build-arg HEARBY_BASE_PATH=/hearby -t hearby:sub .
docker run -d --name hearby --restart unless-stopped --memory 768m --cpus 1 \
  -p 127.0.0.1:47100:47100 -v hearby-data:/data hearby:sub
curl -s http://127.0.0.1:47100/healthz
```

To update: build the new image, `docker rm -f hearby`, run again with the same volume (migrations run at start).

## Alternative: AWS EC2 behind an ALB (runbook, not used for the live demo)

Shape: **Internet → ALB (HTTPS, 443) → EC2 (nginx :80) → Node (127.0.0.1:47100)**.
One Node process serves the landing page at `/`, the web app at `/app/`, the API at `/v1` and the WebSocket at `/rt`, so there is one origin and no CORS to configure.

## 1. The box
- Amazon Linux 2023 or Ubuntu 22.04+, 2 vCPU / 2 GB RAM is plenty for the demo.
- Security group: allow inbound **80 only from the ALB's security group**; SSH from your own IP only.
- Install Node 22, nginx and pm2: `npm install -g pm2`.

## 2. Database and Redis
- **Quick path (demo):** leave `DATABASE_URL` and `REDIS_URL` unset. The server then uses in-process PGlite stored in `PGLITE_DIR` (default `apps/server/.data`) and in-memory realtime. Fine for one instance; back up that directory.
- **Proper path:** create an RDS Postgres 16 instance and set `DATABASE_URL`; add ElastiCache Redis and set `REDIS_URL` if you ever run more than one Node process. Migrations run automatically at startup.

## 3. Install and build
```bash
git clone https://github.com/<owner>/hearby.git && cd hearby
npm install
npm run build            # shared, server, web export, landing → apps/server/public
cp apps/server/.env.example apps/server/.env
```
Edit `apps/server/.env`: set a long random `JWT_SECRET` (32+ chars), `NODE_ENV=production`, `PORT=47100`, `HOST=127.0.0.1`, and optionally `DATABASE_URL` / `REDIS_URL`.
`NODE_ENV=production` disables `dev-login` and demo reset. The demo accounts still work through normal login if you seed them once: `npm run seed` (handles `ananya_r` and `rajan_plumber`, password `demo1234`).
Seeded accounts are for judges; remove or change the password if you keep the box up after the contest.

## 4. Run with pm2
```bash
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup              # prints one command to run so pm2 starts at boot
curl -s http://127.0.0.1:47100/healthz
```
Keep `instances: 1` unless `REDIS_URL` is set.

## 5. nginx
```bash
sudo cp deploy/nginx-hearby.conf /etc/nginx/conf.d/hearby.conf
sudo nginx -t && sudo systemctl reload nginx
```
The `/rt` block forwards the WebSocket upgrade and holds idle sockets open for an hour.

## 6. ALB
1. Target group: protocol HTTP, port 80, health check path `/healthz`, success code 200.
2. Listener 443 with an ACM certificate for your domain, forwarding to that target group. Optionally redirect 80 → 443.
3. ALB supports WebSockets natively. Raise the **idle timeout** to 3600 s so chat sockets are not cut at the 60 s default.
4. Point a Route 53 (or other DNS) record at the ALB.

## 7. Smoke check against the deployment
Open `https://<domain>/` (landing), `https://<domain>/app/` (app), press **Demo neighbourhood** in two tabs and run a booking. The URL must stay up and free until 29 Jan 2027.

## 8. Updating
```bash
git pull && npm install && npm run build && pm2 restart hearby
```

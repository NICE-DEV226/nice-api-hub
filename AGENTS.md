# nice-api-hub

## Deployments

- **Web** (`web/`): Vercel project `web`, root dir `web`, auto-deploys from `main`.
- **API**: Railway project `nice-api-hub` is **NOT git-connected** — pushes to `main` do NOT deploy it. Deploy manually from the api directory:

  ```sh
  cd api && railway up --service nice-api-hub --detach -y
  ```

  Build takes ~4 min. `railway redeploy` only reuses the previous image — it does not pick up new commits.

- **VPS (Contabo)**: stack in `api/compose.yaml` at `/home/deploy/nice-api-hub` on `89.116.28.214` (api + worker + postgres + redis + pot-provider), domain `nice-api.opishero.me` pending DNS. SSH: `ssh-add ~/.ssh/contabo_nicedev` first (passphrase required).

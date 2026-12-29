# Deploying your copy on Render

The root `render.yaml` defines a Docker web service, a PostgreSQL database, and a persistent disk. The existing Dockerfile starts the frontend, backend, Redis, and Celery together. Render generates the Django secret and supplies the database connection privately.

## Before deploying

Commit and push `render.yaml` and the accompanying changes to your GitHub repository. Keep local `.env` files, database files, and credentials out of Git. Review the repository's `LICENSE` before making the service available to others.

## Create the deployment

1. Sign in to [Render](https://render.com/) and connect your GitHub account.
2. Choose **New → Blueprint**, select your repository and branch, and select `render.yaml` if prompted.
3. Review the resource plans and estimated charges before applying the Blueprint. The web service uses 2 GB of RAM because the image runs several processes. PostgreSQL and the persistent disk are billed separately. Adjust the region or plans in `render.yaml` before deploying if needed.
4. Apply the Blueprint and wait for the web service and database to finish provisioning. The service logs show startup and migration progress.
5. Open the service's `onrender.com` URL. Create an account and check that you can sign in and save a workout.

Render supplies the public URL automatically. If you later add a custom domain, set `MAIN_HOST` to its HTTPS URL and `HOSTS` to a comma-separated list of trusted HTTPS URLs in the service's environment settings.

## Before inviting people

Configure an SMTP provider in the web service's environment settings if you want welcome emails and password resets to work. Set `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_FROM`, and the provider's required `EMAIL_USE_TLS` or `EMAIL_USE_SSL` setting. Enter credentials directly in Render's dashboard.

Strava and Sentry are optional. Keep the database private and maintain backups of account and workout data. The persistent disk holds Django migration files, so keep it attached across deploys. Review Render's current backup and billing settings for your chosen plans.

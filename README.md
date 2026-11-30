# SAINS 35th Anniversary Photobooth

Open https://ruminoxq.github.io/sains-photobooth/ in Chrome and allow the camera.

To update: replace `index.html` with the newest photobooth.html (renamed to index.html).

## Auto-delete after 24 hours

Photos and GIFs uploaded for the QR codes are tagged `photobooth` and deleted from Cloudinary once they are more than 24 hours old. The job in `.github/workflows/cloudinary-cleanup.yml` runs every hour.

One-time setup: in this repo go to **Settings › Secrets and variables › Actions › New repository secret** and add:

| Name | Where to find it |
|---|---|
| `CLOUDINARY_CLOUD_NAME` | Cloudinary dashboard (same as in the booth settings) |
| `CLOUDINARY_API_KEY` | Cloudinary › Settings › API Keys |
| `CLOUDINARY_API_SECRET` | Cloudinary › Settings › API Keys (click to reveal) |

To test, open **Actions › Delete photobooth photos after 24 hours › Run workflow** and tick *Only list what would be deleted*.

Only files with the `photobooth` tag are deleted. Uploads made before this was added have no tag and are left alone.

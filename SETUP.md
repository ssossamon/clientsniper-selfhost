# ClientSniper AI: set up your own copy (2.5.0)

You are running your own copy of ClientSniper AI in your own Netlify account. Your contacts stay in your browser, your cloud backups go to your own storage, and the seller never holds your data. This guide takes about 15 minutes.

## What you need
- A free [GitHub](https://github.com) account and a free [Netlify](https://netlify.com) account.
- Your Agency license key.
- The Chrome browser.

## 1. Put it on your Netlify
1. Click your deploy link: https://app.netlify.com/start/deploy?repository=https%3A%2F%2Fgithub.com%2Fssossamon%2Fclientsniper-selfhost#CSN_ADMIN_KEY=
2. Sign in with GitHub when asked. Netlify makes a copy of the project in your GitHub and builds your site.
3. When it asks for **CSN_ADMIN_KEY**, invent a long password (20 or more letters and numbers) and paste it in. Keep it somewhere safe. It protects your setup page.
4. Click Deploy and wait a minute or two. Netlify shows your site address (https://something.netlify.app).

## 2. Check that it works
1. Open `https://YOUR-SITE.netlify.app/setup/`.
2. Type your admin password and your license key, then click **Run the checks**.
3. Every line should show a green tick. If one does not, the page tells you what to do.

## 3. Start using it
1. Open `https://YOUR-SITE.netlify.app/app/`.
2. In Settings, paste your license key, then add your own AI key.
3. Settings also has **Download backup** and **Encrypted cloud backup**. The cloud copy is stored in your own Netlify, encrypted with a passphrase only you know.

## 4. The Chrome extension
The extension is in the `downloads` folder of your site (`https://YOUR-SITE.netlify.app/downloads/clientsniper-extension.zip`). By default it talks to the seller's site, so point it at yours:
1. Unzip it. Open `config.js` and change the address on line 2 to your own site address.
2. Open `manifest.json` and replace `https://clientsniper-ai.netlify.app` with your site address in the two places it appears (one ends in `/*`, the other in `/app/*`).
3. In `chrome://extensions` turn on Developer mode, click Load unpacked and pick the folder.

An easier one-click version of this step is planned.

## Updates
The app tells you in the left sidebar when a newer version exists. To update: download a backup first (Settings). Then open your copy of the project on GitHub. If you see a **Sync fork** button, click it and then **Update branch**: Netlify redeploys by itself. If you do not see it, contact the seller for the update steps for your copy.

## Good to know
- **Netlify's free plan** has a monthly credit allowance. One person's use is tiny (AI requests go from your browser straight to your AI provider, not through Netlify). If a busy site runs out, Netlify pauses it until the next month or you upgrade.
- **Your own legal pages.** The seller's terms and privacy pages are not included. If you use this for clients, publish your own.
- **One license, limited sites.** Running your own copy is part of the Agency plan, which allows up to 3 sites. Remove an old site or contact support to move one.
- **Support.** Contact the seller with the output of your setup page.

# ClientSniper AI: set up your own copy (2.6.0)

You are running your own copy of ClientSniper AI in your own Netlify account. Your contacts stay in your browser, your cloud backups go to your own storage, and the seller never holds your data. This guide takes about 15 minutes.

## What you need
- A free [GitHub](https://github.com) account and a free [Netlify](https://netlify.com) account.
- Your Agency license key.
- The Chrome browser.

## 1. Put it on your Netlify
1. Click your deploy link: https://app.netlify.com/start/deploy?repository=https%3A%2F%2Fgithub.com%2Fssossamon%2Fclientsniper-selfhost#CSN_ADMIN_KEY=
2. Sign in with GitHub when asked. Netlify makes a copy of the project in your GitHub and builds your site.
3. Click Deploy and wait a minute or two. Netlify shows your site address (https://something.netlify.app). If the screen asks for **CSN_ADMIN_KEY**, follow step 4 on that screen. If it does not ask, that is normal: your setup page stays locked until you add the password yourself, as below.
4. **Add your admin password** (this protects your setup page). In Netlify open your new site, then **Project configuration**, then **Environment variables**, then **Add a variable**.
   - **Key** (the name box): type exactly `CSN_ADMIN_KEY`. Never put your password in this box.
   - **Value** (the box under "Production"): make up a long password of 20 or more letters and numbers, no spaces, and keep it somewhere safe.
   - **Secret / scopes:** if you tick "Contains secret values", also tick **Functions**. If you leave secret unticked, "All scopes" is fine.
   - Click **Save variable**. The list should now show `CSN_ADMIN_KEY`.
5. **Rebuild once so the site picks it up.** Open **Deploys**, click **Trigger deploy**, then **Deploy project**, and wait for "Published". A new password is only noticed after a rebuild.

## 2. Check that it works
1. Open `https://YOUR-SITE.netlify.app/setup/`.
2. Type your admin password and your license key, then click **Run the checks**.
3. Every line should show a green tick. If one does not, the page tells you what to do.

## 3. Start using it
1. Open `https://YOUR-SITE.netlify.app/app/`.
2. In Settings, paste your license key, then add your own AI key.
3. Settings also has **Download backup** and **Encrypted cloud backup**. The cloud copy is stored in your own Netlify, encrypted with a passphrase only you know.

## 4. The Chrome extension
The extension is in the `downloads` folder of your site (`https://YOUR-SITE.netlify.app/downloads/clientsniper-extension.zip`).
1. Unzip it. In `chrome://extensions` turn on Developer mode, click **Load unpacked** and pick the unzipped folder.
2. Click the extension's icon to open its side panel, then open **Settings**.
3. In **Your ClientSniper address** paste your site address (your setup page shows it with a Copy button) and click **Save**. Chrome asks permission to connect to that one address: click **Allow**.
4. Reload your ClientSniper tab. The left sidebar of the app should now show the extension's version with a tick.

## Updates
The app tells you in the left sidebar when a newer version exists. Your copy keeps working as it is until you choose to update. To update: download a backup first (Settings), then follow the update steps the seller sends you for your copy. A one-click automatic update is planned.

## Good to know
- **Netlify's free plan** has a monthly credit allowance (300 credits a month when this guide was written; check netlify.com/pricing). One person's use of the app is tiny: AI requests go from your browser straight to your AI provider, not through Netlify. What uses credits is **rebuilding the site**: each deploy costs about 15 credits, so the free allowance covers roughly 20 rebuilds a month. Rebuild only when you need to (for example after changing a setting). If a site runs out of credits, Netlify pauses it until the next month or you upgrade.
- **Your own legal pages.** The seller's terms and privacy pages are not included. If you use this for clients, publish your own.
- **One license, limited sites.** Running your own copy is part of the Agency plan, which allows up to 3 sites. Remove an old site or contact support to move one.
- **Support.** Contact the seller with the output of your setup page.

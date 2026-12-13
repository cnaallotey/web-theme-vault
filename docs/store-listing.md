# Listing the Shopify app and the WordPress plugin

Steps for the owner. Written on Dec 13, 2026, from the official Shopify and WordPress.org pages linked under each section. Store rules change, so check each linked page again on the day you submit.

## Before either one

- [ ] **Privacy policy and terms pages.** Both stores need a privacy policy at its own URL. Drafts are at `/privacy` and `/terms` (built Dec 13), written from what the product does. **Fill in the parts marked PLACEHOLDER and approve the text** before you submit: company name and address, privacy contact, refunds, liability and governing law.
- [ ] **Demo.** A store or site where reviewers can see a theme live, plus a themejs account they can sign in to. Both stores want test sign-ins **without** two-step sign-in or single sign-on.

## Shopify App Store

### A blocker first

Shopify's requirement 1.2 says: "Apps that use off-platform billing cannot be distributed through the Shopify App store." All charges must go through Shopify's app pricing or Billing API.

themejs charges through Chargebee, and Shopify billing is paused (spec, Dec 13). A Shopify store would need a paid themejs plan to keep themes showing, so **the app would probably be refused in review as things stand.** Choose one of these before you submit:

1. Charge Shopify stores through Shopify's billing (un-pause that question), or
2. Don't list it in the App Store yet. Shopify stores can still install the app through a custom install link. Only "Public" apps are reviewed, and an app's distribution can't be changed once it is set, so keep a separate app for a later public listing.

I found no official rule on whether an app may need an outside account to work. The rule on charging is clear.

### What's already done in the code

- The script is added by an **app embed block** (theme app extension), as rule 5.1.1 requires. Shopify's older ScriptTag method is being switched off (script tags stop running on storefronts on 1 March 2027), so nothing needs to change here.
- The three required privacy webhooks (`customers/data_request`, `customers/redact`, `shop/redact`) are subscribed in `integrations/shopify/shopify.app.toml`.
- The app page loads Shopify's App Bridge script.

### Prepare

1. **Register for the App Store.** In Shopify's Dev Dashboard go to Organization settings → Organization → App Store registration → Register. This needs a Partner account, a one-time fee of $19, and the Owner or Admin role. Shopify takes 0% of the first $1M of lifetime revenue, then 15%.
2. **Create the app** in the Dev Dashboard and set its distribution to **Public** (this can't be changed later). Copy its client ID into `integrations/shopify/shopify.app.toml` and send me the client ID and secret for the Wrangler settings.
3. **Deploy the app and its extension** with the Shopify CLI from `integrations/shopify` (`shopify app deploy`).
4. **Onboarding.** App embeds are **off** after install, so the merchant has to turn one on. Rule 5.1.3 asks for clear steps, ideally a link that opens the theme editor with the embed ready to turn on: `https://<shop>/admin/themes/current/editor?context=apps&activateAppId=<client_id>/themejs`. The app page already shows this link.
5. **Listing.**
   - Name: 30 characters or fewer, brand first.
   - Icon: 1200 × 1200 PNG or JPEG, no text.
   - Feature media: a 1600 × 900 image or a 2–3 minute video.
   - Screenshots: 3–6 at 1600 × 900, of the real product, no browser frame, no prices in the images.
   - Text: introduction up to 100 characters, details up to 500, each feature up to 80, up to 5 search terms.
   - The demo store URL and the privacy policy URL.

### Submit

6. On the app's App Store review page, fill in:
   - an emergency contact (email and phone);
   - an API contact email without the word "Shopify";
   - app URLs without "Shopify" or "Example";
   - the 1200 × 1200 icon and at least one listing;
   - the protected customer data form, where you can opt out because the app reads no customer data.
7. Add an English screen recording of installing the app, turning on the embed and seeing a theme on the store. Add the test sign-in.
8. Pass the automatic checks and submit. Only one new app can be in review at a time.

### After

9. The status moves from "Waiting for review" to "Address feedback" to "Published". Allow mail from noreply@shopify.com. Not answering feedback over two or more rounds can lead to a waiting period before you can submit again. Shopify publishes no review time; people on its forum report 5 to 30 business days.

Sources: [App Store requirements](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements), [Submit for review](https://shopify.dev/docs/apps/launch/app-store-review/submit-app-for-review), [Requirements checklist](https://shopify.dev/docs/apps/launch/app-requirements-checklist), [Theme app extensions](https://shopify.dev/docs/apps/build/online-store/theme-app-extensions/configuration), [ScriptTag deprecation](https://shopify.dev/docs/apps/build/online-store/script-tag-deprecation), [Privacy webhooks](https://shopify.dev/docs/apps/build/compliance/privacy-law-compliance), [Revenue share](https://shopify.dev/docs/apps/launch/distribution/revenue-share.md)

## WordPress plugin directory

### What's already done in the code

- `integrations/wordpress/themejs/readme.txt` has the required headers, a GPLv2-or-later licence and an "External services" section, which guidelines 6 and 7 ask for. A plugin that fronts a paid service is allowed if the service does real work and the readme says so.
- The plugin sends nothing until the site ID is pasted. Entering it counts as agreeing to use the service.

### Prepare

1. **Account.** Make a WordPress.org account with a real email (a company email if you're submitting for Clientra). **Two-step sign-in is required to submit.** Allow mail from plugins@wordpress.org.
2. **Readme fixes** (tell me the values and I'll make them):
   - `Contributors:` must be real WordPress.org usernames. It says `themejs` now; change it to yours.
   - `Tested up to:` says 6.7. Set it to the newest major WordPress version on the day you submit.
   - Replace the placeholder terms and privacy links once those pages exist.
   - The plugin's URL name (slug) can't be changed after submission. Guideline 17 says it can't start with someone else's trademark; "themejs" is your own.
3. **Run Plugin Check.** Install the [Plugin Check](https://wordpress.org/plugins/plugin-check/) plugin on a test WordPress site and run its "Plugin Repo" checks on themejs. Errors block the submission; passing doesn't guarantee approval.
4. **Zip** the `integrations/wordpress/themejs` folder, with `themejs.php` at the top level of the folder.

### Submit

5. Upload the zip at <https://wordpress.org/plugins/developers/add/> with a short description. The review happens within about 14 business days of reaching the queue, and the team emails you about anything to fix.

### After approval

6. You'll get Subversion (SVN) access by email. The username is your WordPress.org username (case matters); set an SVN password under Account Settings.
7. The repository has `/trunk` for the current code, `/tags/0.1.0` and so on for releases, and `/assets` for the icon, banner and screenshots.
8. To release:
   - put the code in `trunk`;
   - make sure `Stable tag` in `trunk/readme.txt` matches the version;
   - run `svn cp trunk tags/0.1.0`;
   - commit with a message.

   Changes can take up to 6 hours to show. Raise the version number for every release.

Sources: [Detailed plugin guidelines](https://developer.wordpress.org/plugins/wordpress-org/detailed-plugin-guidelines/), [Planning and submitting](https://developer.wordpress.org/plugins/wordpress-org/planning-submitting-and-maintaining-plugins/), [How readme.txt works](https://developer.wordpress.org/plugins/wordpress-org/how-your-readme-txt-works/), [Using Subversion](https://developer.wordpress.org/plugins/wordpress-org/how-to-use-subversion/), [Plugin Check and 2FA now required](https://make.wordpress.org/plugins/2024/10/01/plugin-check-and-2fa-now-mandatory-for-new-plugin-submissions/)

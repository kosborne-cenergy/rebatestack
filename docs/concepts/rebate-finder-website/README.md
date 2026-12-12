# Home Improvement Rebate Finder: website

A website that helps homeowners find rebates, grants and discounts for home projects. It has a 3-step sign-up form (address, project, contact) that saves to a MySQL database. It follows the brief in `../chatgpt recommendations/`.

> **"Home Improvement Rebate Finder" is the working name from the brief.** To change it, search all files for `Rebate Finder` and replace it. Also replace `hello@example.com` in `index.html`.

## What's in this folder

| File | What it is |
|---|---|
| `index.html` | Home page: hero, how it works, where the money comes from, projects, savings report example, Do It for Me, who qualifies, questions |
| `register.html` + `register.js` | The sign-up form (address, utility companies, projects, timing, contact), with a live energy-rebate estimate |
| `styles.css` | All the colors and layout for both pages |
| `graphics/` | Logo, favicon, hero illustration, 15 project icons, and the link preview picture |
| `api/register.php` | Saves each sign-up to the database (with spam protection) |
| `schema.sql` | Creates the database table |
| `api/config.local.php.example` | Template for your database password |

## Putting it online (any host with PHP + MySQL, e.g. cPanel or Hostinger)

1. In your hosting control panel, create a **MySQL database** and a **database user**.
2. Open **phpMyAdmin**, select the database, click **Import**, and upload `schema.sql`.
3. Copy `api/config.local.php.example` to `api/config.local.php` and fill in the database name, user, password, and a long random `ip_salt`. Add your email in `notify_email` if you want an email for each sign-up.
4. Upload everything in this folder **except** `README.md` and `schema.sql` to your `public_html` folder.
5. Open `yoursite.com/register.html`, sign up once, and check that a row appears in the `home_rebate_registrations` table in phpMyAdmin.

To see sign-ups, open phpMyAdmin and select the `home_rebate_registrations` table. You can **Export** it as a CSV for Excel or Google Sheets.

To try it on your Mac first, open `index.html` in a browser. The sign-up form only saves once it's on a server with PHP and MySQL.

## Before you launch: please check these

- **Rebate facts.** The only dollar amounts on the site are the federal limits for the home energy rebate programs that states run (heat pump, panel, wiring, insulation, water heater, appliances), reviewed December 2026. Everything else says "Varies". The savings report on the home page is a clearly labeled made-up example. Check what's actually open in your pilot area before advertising amounts.
- **Do It for Me.** The site calls it optional and shows no price. Decide pricing and terms (and check any rules on charging fees for application help) before launch.
- **Federal tax credits.** The FAQ says the 25C/25D home energy tax credits ended for upgrades placed in service after Dec 31, 2025. Keep that current.
- **Privacy Policy and Terms.** The links are placeholders (`#`). You need real pages, because you collect income ranges and phone numbers.
- **Phone and text consent.** If you'll call or text people, have the consent wording reviewed. US telemarketing rules (TCPA) are strict.
- **Link preview image.** A simple one is already in `graphics/social-share-1200x630.png`. For a nicer one, use `Task6 – Link preview image` and save the result over that file.
- **Do not add a field for Social Security numbers or bank details.** The site promises it never asks for them.
- The site says it's independent and not a government agency. Keep that disclaimer.

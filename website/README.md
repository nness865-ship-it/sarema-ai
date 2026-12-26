# SaReMa website (step 1: validation)

One file, `index.html`, with no build step. Open it in a browser to see it.

## 1. Connect the waitlist (5 minutes)

1. Make a free form at https://formspree.io (or Getform or Basin). You'll get an address like `https://formspree.io/f/abcdwxyz`.
2. Open `index.html`, find this line near the bottom and paste the address between the quotes:

   ```js
   const WAITLIST_ENDPOINT = "";
   ```

3. Each sign-up then lands in your Formspree inbox with these fields: name, email, role, level, country, what they'd pay, and their level-test results.

If the line is left empty, the form only shows a "Preview only" message and nothing is saved.

## 2. Put it online (free)

- **Easiest:** go to https://app.netlify.com/drop and drag this `website` folder onto the page. You get a link at once, and you can add your own domain later.
- **Alternatives:** Vercel, Cloudflare Pages or GitHub Pages work the same way.

The mic part of the level test needs `https://`, which all of these give you.

## 3. Before you share it widely

- Change the founding-member offer (₹1,499 for the first year, first 200 people) if you want a different one. It's in two places: the hero note and the waitlist section.
- Add a contact email and a short privacy note, because you're collecting emails.
- Record a 60-second Trainer video and put it in the hero once you have it.

## What to measure

- Visitors, then level tests finished, then sign-ups.
- The "What would you pay?" answers tell you whether ₹299 a month is right.

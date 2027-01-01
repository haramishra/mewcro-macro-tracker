# mewcro

A calorie-deficit and macro tracker. Describe what you ate in plain words and it works out the
calories, protein, carbs, fat and fiber.

- **Log by typing.** Gemini estimates meals from a description, and you review them before saving.
- **Known foods skip the AI.** Everyday foods, and anything you've logged or saved before, are matched on your device. Only the rest of a description goes to Gemini.
- **Scan packets.** Barcodes are looked up in Open Food Facts.
- **Your foods build up.** New foods from meals and scanned packets are added to your saved foods.
- **Works offline.** Data lives in IndexedDB and syncs to Supabase in the background. AI estimates and barcode lookups need a connection.
- **See trends.** Progress and trends pages, and a day's nutrition as an image to share.

Built with Next.js, React, Tailwind CSS, Supabase, Clerk and the Gemini API.

Nutrition numbers are estimates, not medical advice.

## Run it yourself

You need Node.js 22 or later, a [Supabase](https://supabase.com) project, a [Clerk](https://clerk.com) app and a
[Gemini API key](https://aistudio.google.com/apikey).

1. Install the dependencies and create your settings file:

   ```bash
   npm install
   cp .env.example .env.local
   ```

2. Fill in `.env.local`. The comments in it say where each value comes from.

3. Create the tables. In the Supabase SQL editor, run each file in `supabase/migrations`, oldest first.
   When you update the app, run any new ones before you deploy it.

4. Set up sign-in in the [Clerk dashboard](https://dashboard.clerk.com):
   - Under **User & authentication**, turn on sign-up and sign-in with an **email verification code** and turn off
     passwords. Otherwise signing up asks for a password that signing in never uses.
   - Anyone can sign up at `/signup` and use your Gemini quota. To keep the app to yourself, set **Access mode** to
     **Invite-only** and add a user for yourself under **Users**.

5. Let Supabase accept Clerk's sessions:
   - Turn on [Clerk's Supabase integration](https://dashboard.clerk.com/setup/supabase) and copy the Clerk domain it shows.
   - In Supabase, under **Authentication → Sign In / Providers → Third-Party Auth**, add Clerk with that domain.
   - On a `vercel.app` address, Clerk's production keys work through your own site, so add a **Custom OIDC** provider
     instead, with `https://<your-app>.vercel.app/__clerk` as the issuer URL.
   - Turn off new sign-ups in Supabase too. The app doesn't use Supabase's own accounts.

6. Start the app with `npm run dev` and open <http://localhost:3000>. Sign up with your email, then enter the code you're sent.

To deploy, set the same environment variables on your host.

### Good to know

- Dates use the `Asia/Kolkata` timezone. Change `APP_TIMEZONE` in `lib/dates.ts` for another one.
- Weight tracking is off. Set `WEIGHT_TRACKING` to `true` in `lib/features.ts` to turn it on.
- `/api/analyze` requires sign-in but has no per-user rate limit. Add one before opening the app to the public.
- The parts of meal descriptions that aren't recognised, and the names and serving sizes of foods you saved or scanned, are sent to Google's Gemini API. Scanned barcodes are sent to Open Food Facts.
- Row level security limits each user to their own rows. Keep it on.

## Contributing

Issues and pull requests are welcome. For a large change, open an issue first. Before sending a pull request, run:

```bash
npm test
npm run lint
npm run typecheck
```

Don't include real keys or personal health data in issues, tests or screenshots.

## Credits

- Starter food numbers: [USDA FoodData Central](https://fdc.nal.usda.gov) and the
  [Indian Nutrient Databank](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-)
- Packaged foods: [Open Food Facts](https://world.openfoodfacts.org), under the Open Database License
- Agent skills in `.claude/skills`: [supabase/agent-skills](https://github.com/supabase/agent-skills), MIT

## License

[MIT](LICENSE) for this project's code. Third-party data and the bundled agent skills keep their own terms.

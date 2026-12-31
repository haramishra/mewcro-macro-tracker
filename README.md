# mewcro

A calorie-deficit and macro tracker. Describe what you ate in plain words and it works out the
calories, protein, carbs, fat and fiber.

- **Log by typing.** Gemini estimates meals from a description, and you review them before saving.
- **Common foods skip the AI.** Everyday foods, and anything you've logged or saved before, are matched on your device.
- **Scan packets.** Barcodes are looked up in Open Food Facts.
- **Works offline.** Data lives in IndexedDB and syncs to Supabase in the background. AI estimates and barcode lookups need a connection.
- **See trends.** Progress and trends pages, and a day's nutrition as an image to share.

Built with Next.js, React, Tailwind CSS, Supabase and the Gemini API.

Nutrition numbers are estimates, not medical advice.

## Run it yourself

You need Node.js 22 or later, a [Supabase](https://supabase.com) project and a
[Gemini API key](https://aistudio.google.com/apikey).

1. Install the dependencies and create your settings file:

   ```bash
   npm install
   cp .env.example .env.local
   ```

2. Fill in `.env.local`. The comments in it say where each value comes from.

3. Create the tables. In the Supabase SQL editor, run each file in `supabase/migrations`, oldest first.

4. In Supabase's authentication settings:
   - Add `http://localhost:3000/auth/callback` to the allowed redirect URLs, plus the same path on your own domain if you deploy.
   - **Turn off new sign-ups.** The app has no sign-up page, but the Supabase key is public, so anyone could
     otherwise create an account through the API and use up your Gemini quota.
   - Add a user for yourself.

5. Start the app with `npm run dev` and open <http://localhost:3000>. Sign in, or use "Set or reset password" to
   choose a password by email.

To deploy, set the same four environment variables on your host.

### Good to know

- Dates use the `Asia/Kolkata` timezone. Change `APP_TIMEZONE` in `lib/dates.ts` for another one.
- Weight tracking is off. Set `WEIGHT_TRACKING` to `true` in `lib/features.ts` to turn it on.
- `/api/analyze` requires sign-in but has no per-user rate limit. Add one before opening the app to the public.
- Meal descriptions, and the names and serving sizes of saved foods, are sent to Google's Gemini API. Scanned barcodes are sent to Open Food Facts.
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

"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <div className="surface space-y-4">
        <h1 className="display text-3xl leading-none">Couldn&apos;t load this page</h1>
        <p>
          Either the database didn&apos;t answer as expected, or this browser is blocking the storage mewcro keeps your
          data in. If this is a new setup, check that the migration has been run in Supabase.
        </p>
        <p className="text-sm break-words text-soft">{error.message}</p>
        <Button onClick={() => retry()}>Try again</Button>
      </div>
    </main>
  );
}
